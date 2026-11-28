// Run: node --test tests/event-group-ranking.test.cjs
// Synthetic fixtures only. Covers the multi-group (조) EVENT: combined ranking policies and group sign-up.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(relative, overrides = {}) {
    const filename = path.resolve(root, relative);
    const module = { exports: {} };
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText;
    const localRequire = id => {
        if (Object.hasOwn(overrides, id)) return overrides[id];
        if (id.startsWith('./')) return load(path.relative(root, path.resolve(path.dirname(filename), `${id}.ts`)), overrides);
        return require(id);
    };
    new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
    return module.exports;
}

const { combineEventGroupResults, getEventGroupRounds } = load('src/lib/round-final-results.ts');

let seq = 0;
function bowler(name, scores, { handicap = 0, entryGroupId = null } = {}) {
    seq += 1;
    const id = `reg-${name}`;
    return {
        participant: {
            id: `rp-${name}-${seq}`, registrationId: id, handicap: null,
            createdAt: new Date(Date.UTC(2026, 10, 1, 0, seq)).toISOString(),
            registration: { id, guestName: name, guestTeamName: 'Club', handicap, entryGroupId },
        },
        scores: scores.map((score, i) => ({ registrationId: id, gameNumber: i + 1, score })),
    };
}
function group(number, bowlers, { settings = {}, maxParticipants = null } = {}) {
    return {
        id: `round-${number}`, roundNumber: number,
        tournament: { type: 'EVENT', maxParticipants, settings: JSON.stringify({ gameCount: 3, gameMode: 'INDIVIDUAL', groupCount: 2, ...settings }) },
        participants: bowlers.map(b => b.participant),
        individualScores: bowlers.flatMap(b => b.scores),
    };
}
const rows = result => result.sortedResults.map(r => `${r.groupNumber}:${r.name}:${r.total}`);

// A bowls both groups (better in 2조); D is listed in 1조 but only bowled 2조; G is listed but has not bowled yet.
function twoGroups() {
    return [
        group(1, [bowler('A', [200, 200, 200]), bowler('B', [190, 190, 190]), bowler('C', [180, 180, 180]), bowler('D', []), bowler('G', [])]),
        group(2, [bowler('A', [210, 210, 210]), bowler('E', [205, 205, 205]), bowler('D', [100, 100, 100]), bowler('F', [170, 170, 170])]),
    ];
}

test('DEDUP_BEST ranks each bowler once with their best group', () => {
    assert.deepEqual(rows(combineEventGroupResults(twoGroups(), 'DEDUP_BEST', 2)),
        ['2:A:630', '2:E:615', '1:B:570', '1:C:540', '2:F:510', '2:D:300', '1:G:0']);
});

test('ALLOW_DUPLICATES keeps every bowled game set but not an empty row for a bowler who bowled elsewhere', () => {
    assert.deepEqual(rows(combineEventGroupResults(twoGroups(), 'ALLOW_DUPLICATES', 2)),
        ['2:A:630', '2:E:615', '1:A:600', '1:B:570', '1:C:540', '2:F:510', '2:D:300', '1:G:0']);
});

test('DEDUP_IF_ALL_GROUPS only merges bowlers who actually bowled every group', () => {
    const groups = twoGroups();
    // H bowled 1조 only but is also listed (no scores) in 2조, so H is not an all-groups bowler.
    groups[0].participants.push(bowler('H', [150, 150, 150]).participant);
    groups[0].individualScores.push(...bowler('H', [150, 150, 150]).scores);
    groups[1].participants.push(bowler('H', []).participant);
    const result = combineEventGroupResults(groups, 'DEDUP_IF_ALL_GROUPS', 2);
    assert.deepEqual(rows(result), ['2:A:630', '2:E:615', '1:B:570', '1:C:540', '2:F:510', '1:H:450', '2:D:300', '1:G:0']);
    assert.equal(result.sortedResults.filter(r => r.name === 'A').length, 1);
});

test('DEDUP_IF_ALL_GROUPS keeps both rows of a bowler who skipped one of three groups', () => {
    const groups = [
        group(1, [bowler('A', [200, 200, 200])]),
        group(2, [bowler('A', [210, 210, 210]), bowler('B', [100, 100, 100])]),
        group(3, [bowler('B', [120, 120, 120])]),
    ];
    assert.deepEqual(rows(combineEventGroupResults(groups, 'DEDUP_IF_ALL_GROUPS', 3)), ['2:A:630', '1:A:600', '3:B:360', '2:B:300']);
});

test('TOP3_UNIQUE gives the podium to three different bowlers and allows repeats below', () => {
    assert.deepEqual(rows(combineEventGroupResults(twoGroups(), 'TOP3_UNIQUE', 2)),
        ['2:A:630', '2:E:615', '1:B:570', '1:A:600', '1:C:540', '2:F:510', '2:D:300', '1:G:0']);
});

test('parallel groups never apply the sequential minus handicap of earlier rounds', () => {
    const settings = { minusHandicapRank1: -20 };
    const groups = [group(1, [bowler('A', [200, 200, 200])], { settings }), group(2, [bowler('A', [200, 200, 200])], { settings })];
    groups[1].prevRoundWinners = { rank1: { name: 'A', team: 'Club' } };
    assert.deepEqual(rows(combineEventGroupResults(groups, 'ALLOW_DUPLICATES', 2)), ['1:A:600', '2:A:600']);
});

test('each group excludes its own waitlist', () => {
    const groups = [
        group(1, [bowler('A', [200, 200, 200]), bowler('B', [150, 150, 150]), bowler('W', [299, 299, 299])], { maxParticipants: 2 }),
        group(2, [bowler('C', [100, 100, 100])], { maxParticipants: 2 }),
    ];
    assert.deepEqual(rows(combineEventGroupResults(groups, 'DEDUP_BEST', 2)), ['1:A:600', '1:B:450', '2:C:300']);
});

test('team groups are merged by their member set across groups', () => {
    const settings = { gameMode: 'TEAM_2' };
    const groups = [
        group(1, [bowler('A', [200, 200, 200], { entryGroupId: 'group_1' }), bowler('B', [100, 100, 100], { entryGroupId: 'group_1' })], { settings }),
        group(2, [bowler('A', [210, 210, 210], { entryGroupId: 'group_1' }), bowler('B', [100, 100, 100], { entryGroupId: 'group_1' })], { settings }),
    ];
    const result = combineEventGroupResults(groups, 'DEDUP_BEST', 2);
    assert.equal(result.isTeamEvent, true);
    assert.deepEqual(result.sortedResults.map(r => [r.groupNumber, r.total]), [[2, 930]]);
});

test('getEventGroupRounds gives every group the tournament fields the ranking needs', () => {
    const round = { tournament: { type: 'EVENT', settings: '{"gameCount":3}', maxParticipants: 8, rounds: [{ id: 'r1', roundNumber: 1, participants: [] }, { id: 'r2', roundNumber: 2 }] } };
    assert.deepEqual(getEventGroupRounds(round), [{ id: 'r1', roundNumber: 1, participants: [], tournament: { type: 'EVENT', settings: '{"gameCount":3}', maxParticipants: 8 } }]);
    assert.deepEqual(getEventGroupRounds({ tournament: { type: 'CHAMP', rounds: [{ participants: [] }] } }), []);
});

function signUpHarness(roundCount, { existing = null, inRounds = [], participations = [] } = {}) {
    const joined = [];
    const removed = [];
    const tournament = {
        id: 't1', type: 'EVENT', status: 'OPEN', centerId: 'c1', settings: '{}',
        startDate: new Date(Date.now() + 86400000), endDate: new Date(Date.now() + 86400000),
        registrations: [], leagueRounds: Array.from({ length: roundCount }, (_, i) => ({ id: `round-${i + 1}`, roundNumber: i + 1 })),
    };
    const tx = {
        tournamentRegistration: {
            findUnique: async ({ include }) => existing && (include ? { ...existing, roundParticipations: participations.map(roundId => ({ roundId })) } : existing),
            create: async ({ data }) => ({ id: `reg-${data.userId || data.guestName}` }),
            delete: async ({ where }) => { removed.push(['registration', where.id]); },
            deleteMany: async ({ where }) => { removed.push(['registrations', where.userId]); },
        },
        centerMember: { findUnique: async () => null },
        roundParticipant: {
            findUnique: async ({ where }) => inRounds.includes(where.roundId_registrationId.roundId) ? { id: 'rp' } : null,
            upsert: async ({ create }) => { joined.push(create); }, create: async ({ data }) => { joined.push(data); },
            deleteMany: async ({ where }) => { removed.push(['group', where.roundId]); },
        },
        tournamentScore: { deleteMany: async ({ where }) => { removed.push(['scores', where.roundId]); } },
    };
    const prisma = { ...tx, tournament: { findUnique: async () => tournament }, $transaction: async fn => fn(tx) };
    const mod = load('src/app/actions/tournament-reg.ts', {
        '@/lib/prisma': { __esModule: true, default: prisma },
        '@/auth': { auth: async () => ({ user: { id: 'user-1' } }) },
        'next/cache': { revalidatePath() {} },
        '@/lib/tournament-utils': { getEffectiveRoundDate: d => d, calculateTournamentStatus: () => 'OPEN' },
        uuid: { v4: () => 'entry-1' },
    });
    return { joined, removed, registerForTournament: mod.registerForTournament, cancelRegistration: mod.cancelRegistration };
}

test('signing up for a multi-group event joins only the chosen group', async () => {
    const { joined, registerForTournament } = signUpHarness(3);
    await registerForTournament('t1', [{ isMe: true, handicap: 0 }], 'round-2');
    assert.deepEqual(joined, [{ roundId: 'round-2', registrationId: 'reg-user-1' }]);
});

test('signing up for a multi-group event without a valid group is refused', async () => {
    for (const choice of [undefined, 'round-9']) {
        const { joined, registerForTournament } = signUpHarness(2);
        await assert.rejects(registerForTournament('t1', [{ isMe: true, handicap: 0 }], choice), /참가할 조를 선택해 주세요/);
        assert.deepEqual(joined, []);
    }
});

test('a one-group event still joins its only round without a choice', async () => {
    const { joined, registerForTournament } = signUpHarness(1);
    await registerForTournament('t1', [{ isMe: true, handicap: 0 }]);
    assert.deepEqual(joined, [{ roundId: 'round-1', registrationId: 'reg-user-1' }]);
});

test('a bowler already in one group can add another group (multiple entries are allowed)', async () => {
    const { joined, registerForTournament } = signUpHarness(2, { existing: { id: 'reg-user-1' }, inRounds: ['round-1'] });
    await registerForTournament('t1', [{ isMe: true, handicap: 0 }], 'round-2');
    assert.deepEqual(joined, [{ roundId: 'round-2', registrationId: 'reg-user-1' }]);
});

test('signing up twice for the same group is refused', async () => {
    const { joined, registerForTournament } = signUpHarness(2, { existing: { id: 'reg-user-1' }, inRounds: ['round-1'] });
    await assert.rejects(registerForTournament('t1', [{ isMe: true, handicap: 0 }], 'round-1'), /이미 해당 조에 신청하셨습니다/);
    assert.deepEqual(joined, []);
});

test('cancelling one group keeps the other group entry', async () => {
    const { removed, cancelRegistration } = signUpHarness(2, { existing: { id: 'reg-user-1' }, participations: ['round-1', 'round-2'] });
    await cancelRegistration('t1', 'round-2');
    assert.deepEqual(removed, [['group', 'round-2'], ['scores', 'round-2']]);
});

test('cancelling the last group removes the sign-up', async () => {
    const { removed, cancelRegistration } = signUpHarness(2, { existing: { id: 'reg-user-1' }, participations: ['round-2'] });
    await cancelRegistration('t1', 'round-2');
    assert.deepEqual(removed, [['registration', 'reg-user-1']]);
});
