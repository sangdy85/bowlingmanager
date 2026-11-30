// Synthetic fixtures only. No database or production calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createRequire } = require('node:module');

function loadTs(relative, overrides = {}, cache = new Map()) {
  const filename = path.resolve(__dirname, '..', relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const nativeRequire = createRequire(filename);
  const localRequire = id => {
    if (Object.hasOwn(overrides, id)) return overrides[id];
    if (id.startsWith('@/')) return loadTs(`src/${id.slice(2)}.ts`, overrides, cache);
    return nativeRequire(id);
  };
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports;
}

const leaderboardCalls = [];
const baseOverrides = (prisma) => ({
  '@/lib/prisma': { default: prisma, __esModule: true },
  '@/app/actions/league-leaderboard': {
    getLeagueLeaderboard: async id => { leaderboardCalls.push(['team', id]); return { teamStandings: [], awards: {}, metadata: { currentRound: 0 } }; },
    getIndividualLeaderboard: async id => { leaderboardCalls.push(['individual', id]); return { teams: [], top30: [], metadata: {} }; },
  },
  '@/app/actions/champ-results': {
    getChampRoundResults: async () => ({
      gameCount: 3,
      results: [
        { registrationId: 'reg-me', name: '홍길동', team: '-', lane: 52, handicap: 5, gameScores: { 1: 200, 2: 210, 3: 0 }, total: 420, isFemaleChamp: false },
        { registrationId: 'reg-2', name: '김볼링', team: '센터', lane: 31, handicap: 0, gameScores: { 1: 190, 2: 180, 3: 170 }, total: 540, isFemaleChamp: true },
      ],
    }),
  },
});

const service = loadTs('src/lib/mobile-api/center-tournaments.ts', baseOverrides({}));

const day = iso => new Date(iso);

test('status follows the website: finished flag wins, league rounds drive ongoing', () => {
  const now = day('2026-11-30T03:00:00.000Z');
  const base = { id: 't', name: 'L', type: 'LEAGUE', status: 'PLANNING', startDate: day('2026-03-01T00:00:00Z'), endDate: day('2026-12-31T00:00:00Z'), leagueTime: '19:30', settings: null };
  assert.equal(service.tournamentStatus({ ...base, status: 'FINISHED', leagueRounds: [] }, now), 'FINISHED');
  const past = { id: 'r1', roundNumber: 1, date: day('2026-11-01T00:00:00Z'), registrationStart: null };
  const future = { id: 'r2', roundNumber: 2, date: day('2026-12-10T00:00:00Z'), registrationStart: null };
  assert.equal(service.tournamentStatus({ ...base, leagueRounds: [past, future] }, now), 'UPCOMING');
  assert.equal(service.tournamentStatus({ ...base, leagueRounds: [past, future] }, now, true), 'ONGOING');
  const event = { ...base, type: 'EVENT', startDate: day('2026-11-01T01:00:00Z'), endDate: day('2026-11-01T01:00:00Z'), leagueRounds: [] };
  assert.equal(service.tournamentStatus(event, now), 'FINISHED');
});

test('duplicate tournament rows collapse to the one with settings and rounds', () => {
  const rows = [
    { id: 'a', name: '챔프전', settings: null, leagueRounds: [], startDate: day('2026-01-01') },
    { id: 'b', name: '챔프전', settings: '{}', leagueRounds: [{}], startDate: day('2025-01-01') },
    { id: 'c', name: '리그', settings: null, leagueRounds: [], startDate: day('2026-01-01') },
  ];
  assert.deepEqual(service.dedupeTournamentsByName(rows).map(row => row.id), ['b', 'c']);
});

test('info items keep website order and drop empty values', () => {
  const items = service.tournamentInfoItems({
    type: 'CHAMP', startDate: day('2026-01-01'), leagueTime: '20:00', entryFee: 0,
    settings: JSON.stringify({ startDateText: '매주 화요일', gameMode: 'TEAM_3', gameMethod: '3게임', pattern: ' ', hasGrandFinale: 'WINNERS' }),
  });
  assert.deepEqual(items.map(item => item.label), ['일시', '대회 시간', '진행 모드', '경기 방식', '왕중왕전']);
  assert.equal(items[2].value, '3인조 전');
  assert.equal(service.absoluteAttachmentUrl('/uploads/a.pdf'), 'https://www.bowlingmanager.co.kr/uploads/a.pdf');
  assert.equal(service.absoluteAttachmentUrl('javascript:alert(1)'), null);
});

test('league team totals cap each game at 300 and apply the team handicap limit', () => {
  const scores = [
    { handicap: 20, score1: 290, score2: 200, score3: 100 },
    { handicap: 20, score1: 150, score2: 150, score3: 150 },
  ];
  const { games, handicap } = service.leagueTeamGames(scores, { teamHandicapLimit: 30, manualPenalty: 0, storedGames: [null, null, null], useStoredTeamTotals: false });
  assert.equal(handicap, 30);
  assert.deepEqual(games, [300 + 170 - 10, 220 + 170 - 10, 120 + 170 - 10]);
  const stored = service.leagueTeamGames(scores, { teamHandicapLimit: null, manualPenalty: 0, storedGames: [700, 710, 720], useStoredTeamTotals: true });
  assert.deepEqual(stored.games, [700, 710, 720]);
});

test('team leaderboard marks my teams and computes averages', () => {
  const shaped = service.shapeTeamLeaderboard({
    teamStandings: [{ id: 'team-1', name: '배볼러 (A)', wins: 3, draws: 0, losses: 1, points: 3, totalPinfall: 2400, gamesPlayed: 3, highSeries: 2400, highGame: 820 }],
    awards: { team: { average: [{ name: '배볼러 (A)', totalPinfall: 2400, matchCount: 1 }] }, individual: { highGame: [{ playerName: '홍길동', teamName: '배볼러', highGame: 279 }] } },
    metadata: { currentRound: 4 },
  }, ['team-1']);
  assert.equal(shaped.standings[0].isMine, true);
  assert.equal(shaped.standings[0].average, 800);
  assert.equal(shaped.awards.team.average[0].value, 2400);
  assert.deepEqual(shaped.awards.individual.highGame[0], { rank: 1, name: '홍길동', teamName: '배볼러', value: 279 });
});

test('champ round returns ranked results, my lane and the sorted lane list without private fields', async () => {
  const prisma = {
    leagueRound: {
      findUnique: async () => ({
        id: 'round-1', tournamentId: 't1', roundNumber: 3, date: day('2026-11-01T10:00:00Z'), registrationStart: null,
        tournament: { id: 't1', name: '챔프전', type: 'CHAMP', status: 'ONGOING', centerId: 'c1', settings: null, startDate: day('2026-01-01'), endDate: day('2026-12-31'), leagueTime: null, teamHandicapLimit: null, manualTeamHandicaps: null },
        participants: [
          { id: 'p1', lane: 52, isManual: false, registrationId: 'reg-me', registration: { userId: 'me', guestName: null, guestTeamName: null, user: { name: '홍길동' }, team: null } },
          { id: 'p2', lane: 31, isManual: true, registrationId: 'reg-2', registration: { userId: 'u2', guestName: null, guestTeamName: null, user: { name: '김볼링' }, team: { name: '센터' } } },
          { id: 'p3', lane: null, isManual: false, registrationId: 'reg-3', registration: { userId: null, guestName: '게스트', guestTeamName: null, user: null, team: null } },
        ],
        matchups: [],
      }),
    },
  };
  const scoped = loadTs('src/lib/mobile-api/center-tournaments.ts', baseOverrides(prisma));
  const round = await scoped.getMobileCenterRound('me', 'c1', 't1', 'round-1', day('2026-11-30T00:00:00Z'));
  assert.equal(round.label, '3회차');
  assert.equal(round.myLane, '5-2');
  assert.equal(round.champ.results[0].isMe, true);
  assert.deepEqual(round.champ.results[0].games, [200, 210, 0]);
  assert.equal(round.champ.results[0].teamName, null);
  assert.deepEqual(round.lanes.map(row => [row.lane, row.name, row.isMe]), [['(수동)3-1', '김볼링', false], ['5-2', '홍길동', true]]);
  assert.equal(JSON.stringify(round).includes('reg-me'), false);
  assert.equal(await scoped.getMobileCenterRound('me', 'other-center', 't1', 'round-1'), null);
});

test('leaderboards only open for league tournaments in the requested center', async () => {
  const prisma = {
    tournament: { findUnique: async ({ where }) => ({ id: where.id, name: '리그', centerId: 'c1', type: where.id === 'league' ? 'LEAGUE' : 'CHAMP' }) },
    teamMember: { findMany: async () => [] },
  };
  const scoped = loadTs('src/lib/mobile-api/center-tournaments.ts', baseOverrides(prisma));
  assert.equal(await scoped.getMobileTeamLeaderboard('me', 'c1', 'champ'), null);
  assert.equal(await scoped.getMobileIndividualLeaderboard('me', 'c2', 'league'), null);
  const board = await scoped.getMobileTeamLeaderboard('me', 'c1', 'league');
  assert.equal(board.webUrl, 'https://www.bowlingmanager.co.kr/centers/c1/tournaments/league/leaderboard');
  assert.deepEqual(leaderboardCalls.at(-1), ['team', 'league']);
});

test('routes require a mobile session and map missing rows to 404', async () => {
  const load = (relative, userId, result) => loadTs(relative, {
    'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    '@/lib/mobile-api/auth': { getMobileApiUserId: async () => userId },
    '@/lib/mobile-api/center-tournaments': new Proxy({}, { get: () => async () => result }),
  });
  const tournamentRoute = 'src/app/api/mobile/v1/centers/[centerId]/tournaments/[tournamentId]/route.ts';
  const params = { params: Promise.resolve({ centerId: 'c1', tournamentId: 't1' }) };
  assert.equal((await load(tournamentRoute, null, {}).GET(new Request('http://x'), params)).status, 401);
  const missing = await load(tournamentRoute, 'me', null).GET(new Request('http://x'), params);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'TOURNAMENT_NOT_FOUND');
  const ok = await load('src/app/api/mobile/v1/centers/route.ts', 'me', { items: [] }).GET(new Request('http://x'));
  assert.deepEqual(ok.body, { success: true, data: { items: [] } });
});
