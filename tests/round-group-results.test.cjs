// Run: node --test tests/round-group-results.test.cjs
// Synthetic fixtures only. Covers EVENT group (조) ranking and the shared round capacity rule.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(relative) {
    const filename = path.resolve(__dirname, '..', relative);
    const module = { exports: {} };
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const localRequire = id => load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), `${id}.ts`)));
    new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
    return module.exports;
}

const capacity = load('src/lib/round-capacity.ts');
const { getRoundFinalResults } = load('src/lib/round-final-results.ts');

let seq = 0;
function player(name, { group = null, handicap = 0, scores = [], createdAt } = {}) {
    seq += 1;
    const id = `reg-${name}`;
    return {
        participant: {
            id: `rp-${name}`, registrationId: id, handicap: null,
            createdAt: createdAt ?? new Date(Date.UTC(2026, 10, 1, 0, seq)),
            registration: { id, guestName: name, guestTeamName: 'Club', entryGroupId: group, handicap },
        },
        scores: scores.map((score, i) => ({ registrationId: id, gameNumber: i + 1, score })),
    };
}
function round(players, settings = {}, extra = {}) {
    return {
        roundNumber: 1,
        tournament: { type: 'EVENT', maxParticipants: null, settings: JSON.stringify({ gameCount: 3, gameMode: 'TEAM_2', ...settings }), ...extra.tournament },
        participants: players.map(p => p.participant),
        individualScores: players.flatMap(p => p.scores),
        ...extra.round,
    };
}

test('group ranking sums members per game, applies handicap per bowled game and caps each game at 300', () => {
    const r = getRoundFinalResults(round([
        player('A', { group: 'group_1', handicap: 20, scores: [200, 290, 150] }),
        player('B', { group: 'group_1', handicap: 0, scores: [180, 170, 160] }),
        player('C', { group: 'group_2', handicap: 0, scores: [210, 200, 190] }),
        player('D', { group: 'group_2', handicap: 0, scores: [200, 200, 200] }),
    ]));
    assert.equal(r.isTeamEvent, true);
    const byTeam = Object.fromEntries(r.sortedResults.map(x => [x.team, x]));
    assert.deepEqual(byTeam['1조'].scores, [400, 470, 330]); // 290+20 capped to 300
    assert.equal(byTeam['1조'].total, 1200);
    assert.equal(byTeam['1조'].totalHandicap, 50); // 20 + 10 (capped) + 20
    assert.deepEqual(byTeam['1조'].registrationIds, ['reg-A', 'reg-B']);
    assert.equal(byTeam['2조'].total, 1200);
    assert.equal(byTeam['2조'].totalHandicap, 0);
});

test('equal totals are broken by scratch score using only the handicap actually applied', () => {
    const r = getRoundFinalResults(round([
        // Group 1: member B missed game 3, so B's handicap applies to 2 games only.
        player('A', { group: 'group_1', handicap: 0, scores: [200, 200, 200] }),
        player('B', { group: 'group_1', handicap: 30, scores: [170, 170] }),
        // Group 2: no handicap, same 1000 total.
        player('C', { group: 'group_2', scores: [200, 200, 200] }),
        player('D', { group: 'group_2', scores: [200, 200] }),
    ]));
    const byTeam = Object.fromEntries(r.sortedResults.map(x => [x.team, x]));
    assert.equal(byTeam['1조'].total, 1000);
    assert.equal(byTeam['2조'].total, 1000);
    assert.equal(byTeam['1조'].totalHandicap, 60);
    assert.equal(byTeam['2조'].totalHandicap, 0);
    assert.deepEqual(r.sortedResults.map(x => x.team), ['2조', '1조']);
});

test('higher scratch total wins a tie on total', () => {
    const r = getRoundFinalResults(round([
        player('A', { group: 'group_1', handicap: 20, scores: [200, 290, 150] }),
        player('B', { group: 'group_1', scores: [180, 170, 160] }),
        player('C', { group: 'group_2', scores: [210, 200, 190] }),
        player('D', { group: 'group_2', scores: [200, 200, 200] }),
    ]));
    assert.deepEqual(r.sortedResults.map(x => x.team), ['2조', '1조']);
});

test('named and unnamed manual groups get readable labels, never a generated id', () => {
    const r = getRoundFinalResults(round([
        player('A', { group: 'group_1732700000000_k3j2h1x9a_name_불꽃', scores: [200] }),
        player('B', { group: 'group_1732700000000_k3j2h1x9a_name_불꽃', scores: [200] }),
        player('C', { group: 'group_1732700000001_zz9y8x7w6', scores: [100] }),
        player('D', { group: 'group_1732700000001_zz9y8x7w6', scores: [100] }),
    ]));
    assert.deepEqual(r.sortedResults.map(x => x.team), ['불꽃', '조 2']);
    for (const row of r.sortedResults) assert.equal(/\d{6,}/.test(row.team), false, row.team);
});

test('waitlisted players are excluded from the group sum using the round capacity', () => {
    const r = getRoundFinalResults(round([
        player('A', { group: 'group_1', scores: [200, 200, 200] }),
        player('B', { group: 'group_1', scores: [200, 200, 200] }),
        player('C', { group: 'group_1', scores: [300, 300, 300] }),
    ], { roundMaxParticipants: { 1: 2 } }, { tournament: { maxParticipants: 40 } }));
    assert.equal(r.sortedResults.length, 1);
    assert.equal(r.sortedResults[0].total, 1200);
});

test('round capacity prefers the round limit, then the tournament, then settings', () => {
    assert.equal(capacity.getRoundMaxParticipants({ roundNumber: 2, tournament: { maxParticipants: 40 } }, { roundMaxParticipants: { 2: 24 } }), 24);
    assert.equal(capacity.getRoundMaxParticipants({ roundNumber: 1, tournament: { maxParticipants: 40 } }, { roundMaxParticipants: { 2: 24 } }), 40);
    assert.equal(capacity.getRoundMaxParticipants({ roundNumber: 1, tournament: { maxParticipants: null } }, { maxParticipants: 16 }), 16);
    assert.equal(capacity.getRoundMaxParticipants({ roundNumber: 1, tournament: {} }, {}), 0);
    assert.equal(capacity.getRoundMaxParticipants({ roundNumber: 1, tournament: {} }, { roundMaxParticipants: { 1: 'x' } }), 0);
});

test('waitlist is everyone past the capacity in sign-up order', () => {
    const parts = [
        { registrationId: 'late', createdAt: '2026-11-03' },
        { registrationId: 'first', createdAt: '2026-11-01' },
        { registrationId: 'second', createdAt: '2026-11-02' },
    ];
    assert.deepEqual([...capacity.getWaitlistedRegistrationIds(parts, 2)], ['late']);
    assert.equal(capacity.getWaitlistedRegistrationIds(parts, 0).size, 0);
});

test('group numbers and labels', () => {
    assert.equal(capacity.entryGroupNumber('group_3'), 3);
    assert.equal(capacity.entryGroupNumber('group_3_name_A'), 3);
    assert.equal(capacity.entryGroupNumber('group_1732700000000_abc'), null);
    assert.equal(capacity.entryGroupNumber(null), null);
    assert.equal(capacity.entryGroupLabel('group_12'), '12조');
    assert.equal(capacity.entryGroupLabel('group_1732700000000_abc_name_팀A'), '팀A');
    assert.equal(capacity.entryGroupLabel('group_1732700000000_abc'), null);
});

test('lane actions and group actions share the round capacity rule and keep group writes inside the tournament', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/app/actions/round-actions.ts'), 'utf8');
    assert.equal(source.includes('round.tournament.maxParticipants || settings.maxParticipants'), false);
    assert.ok((source.match(/getRoundMaxParticipants\(round, settings\)/g) || []).length >= 3);
    const updateEntry = source.slice(source.indexOf('export async function updateEntryGroupId'), source.indexOf('export async function updateRoundLanes'));
    assert.match(updateEntry, /where: \{ id: \{ in: registrationIds \}, tournamentId \}/);
    const autoGroups = source.slice(source.indexOf('export async function autoAssignEntryGroups'), source.indexOf('export async function updateSingleRegistrationGroup'));
    assert.match(autoGroups, /getWaitlistedRegistrationIds/);
    assert.match(autoGroups, /Number\.isInteger\(teamSize\)/);
    const autoLanes = source.slice(source.indexOf('export async function autoAssignRemaining'), source.indexOf('export async function drawLane'));
    assert.match(autoLanes, /sequenceGroups/);
    assert.match(autoLanes, /entryGroupId: null \}/);
});
