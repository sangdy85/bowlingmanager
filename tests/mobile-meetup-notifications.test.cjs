// Synthetic fixtures only. No Firebase, database, or production calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createRequire } = require('node:module');

function loadService({ prisma = {}, enqueued = [] } = {}) {
  const filename = path.resolve(__dirname, '../src/lib/mobile-api/meetup-notifications.ts');
  const module = { exports: {} };
  const nativeRequire = createRequire(filename);
  const notifications = {
    MOBILE_NOTIFICATION_TYPES: {
      attendanceReminder: 'ATTENDANCE_REMINDER',
      competitionResultsPublished: 'COMPETITION_RESULTS_PUBLISHED',
    },
    enqueueMobileNotifications: async (_tx, inputs) => { enqueued.push(...inputs); },
  };
  const localRequire = id => {
    if (id === '@/lib/prisma') return { default: prisma, __esModule: true };
    if (id === '@/lib/mobile-api/notifications') return notifications;
    return nativeRequire(id);
  };
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports;
}

// Meetup on 2026-12-01 (KST) at 19:30, stored as KST midnight like the app does.
function meetup(overrides = {}) {
  return {
    id: 'event-1', teamId: 'team-1', title: '정기전', eventDate: new Date('2026-12-01T00:00:00+09:00'),
    eventTime: '19:30', location: '강남볼링장', attendanceEnabled: true, laneDrawStatus: 'NOT_STARTED',
    competitionEnabled: false, competitionType: null, competitionStatus: 'DRAFT',
    team: {
      isActive: true,
      members: [
        { id: 'm1', userId: 'u1', blindAt: null },
        { id: 'm2', userId: 'u2', blindAt: null },
        { id: 'm3', userId: 'u3', blindAt: null },
        { id: 'm4', userId: 'u4', blindAt: new Date('2026-11-01T00:00:00Z') },
      ],
    },
    attendances: [
      { memberId: 'm1', status: 'ATTENDING' },
      { memberId: 'm2', status: 'UNANSWERED' },
    ],
    ...overrides,
  };
}

const kst = value => new Date(`${value}+09:00`);

test('reminds only members who have not answered, the day before the meetup', () => {
  const service = loadService();
  const inputs = service.attendanceReminderInputs([meetup()], kst('2026-11-30T20:00:00'));
  assert.deepEqual(inputs.map(item => item.userId), ['u2', 'u3']);
  assert.equal(inputs[0].title, '내일 모임 참석 여부를 알려주세요');
  assert.equal(inputs[0].body, '정기전 · 12월 1일 19:30 · 강남볼링장');
  assert.equal(inputs[0].target, 'EVENT_DETAIL');
  assert.equal(inputs[0].eventId, 'event-1');
  assert.equal(inputs[0].dedupeKey, 'attendance-reminder:event-1:2026-12-01:u2');
});

test('does not remind before the 24-hour window, within the last hour, or during quiet hours', () => {
  const service = loadService();
  assert.equal(service.attendanceReminderInputs([meetup()], kst('2026-11-30T19:00:00')).length, 0);
  assert.equal(service.attendanceReminderInputs([meetup()], kst('2026-12-01T18:45:00')).length, 0);
  assert.equal(service.attendanceReminderInputs([meetup()], kst('2026-11-30T23:00:00')).length, 0);
  assert.equal(service.attendanceReminderInputs([meetup()], kst('2026-12-01T08:59:00')).length, 0);
  const morning = service.attendanceReminderInputs([meetup()], kst('2026-12-01T09:00:00'));
  assert.equal(morning.length, 2);
  assert.equal(morning[0].title, '오늘 모임 참석 여부를 알려주세요');
});

test('skips meetups whose attendance is closed or disabled', () => {
  const service = loadService();
  const now = kst('2026-11-30T20:00:00');
  const closed = [
    meetup({ attendanceEnabled: false }),
    meetup({ laneDrawStatus: 'OPEN' }),
    meetup({ competitionEnabled: true, competitionType: 'TEAM', competitionStatus: 'TEAMS_FINALIZED' }),
    meetup({ team: { ...meetup().team, isActive: false } }),
    meetup({ eventTime: 'bad' }),
  ];
  assert.equal(service.attendanceReminderInputs(closed, now).length, 0);
  const open = meetup({ competitionEnabled: true, competitionType: 'EVENT', competitionStatus: 'ATTENDANCE_OPEN' });
  assert.equal(service.attendanceReminderInputs([open], now).length, 2);
});

test('the generator enqueues reminders found in the scheduled scan', async () => {
  const enqueued = [];
  let query;
  const prisma = {
    teamEvent: { findMany: async args => { query = args; return [meetup()]; } },
    $transaction: async callback => callback({}),
  };
  const service = loadService({ prisma, enqueued });
  const result = await service.generateAttendanceReminderNotifications(kst('2026-11-30T20:00:00'));
  assert.deepEqual(result, { scannedEvents: 1, eligibleMembers: 2 });
  assert.deepEqual(enqueued.map(item => item.userId), ['u2', 'u3']);
  assert.equal(query.where.attendanceEnabled, true);
  assert.equal(query.where.laneDrawStatus, 'NOT_STARTED');
});

test('result notifications go to attending members once per publication revision', async () => {
  const enqueued = [];
  const service = loadService({ enqueued });
  let attendanceQuery;
  const tx = {
    teamEventAttendance: {
      findMany: async args => {
        attendanceQuery = args;
        return [{ member: { userId: 'u1' } }, { member: { userId: 'u2' } }, { member: null }, { member: { userId: 'u1' } }];
      },
    },
  };
  const event = { id: 'event-1', teamId: 'team-1', title: '정기전', competitionMode: 'OFFICIAL', seasonPublicationRevision: 2 };
  await service.enqueueCompetitionResultNotifications(tx, event);
  assert.equal(attendanceQuery.where.status, 'ATTENDING');
  assert.deepEqual(enqueued.map(item => item.userId), ['u1', 'u2']);
  assert.equal(enqueued[0].dedupeKey, 'competition-results:event-1:2:u1');
  assert.equal(enqueued[0].type, 'COMPETITION_RESULTS_PUBLISHED');
  assert.equal(enqueued[0].target, 'COMPETITION_RESULT');
  assert.equal(enqueued[0].body, '정기전 · 내 순위와 시즌 포인트를 확인해 보세요.');
  const mini = service.competitionResultInputs({ ...event, competitionMode: 'MINI' }, ['u1']);
  assert.equal(mini[0].body, '정기전 · 내 순위를 확인해 보세요.');
});

test('result notifications are skipped by test fakes without attendance lookups', async () => {
  const enqueued = [];
  const service = loadService({ enqueued });
  await service.enqueueCompetitionResultNotifications({}, { id: 'e', teamId: 't', title: 'x', competitionMode: 'MINI', seasonPublicationRevision: 1 });
  assert.equal(enqueued.length, 0);
});

test('every competition publish adds the result notification inside its transaction', () => {
  for (const file of ['bowler-hidden.ts', 'team-competition.ts', 'event-competition.ts']) {
    const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/mobile-api', file), 'utf8');
    assert.match(source, /await enqueueCompetitionResultNotifications\(tx, /, file);
  }
});
