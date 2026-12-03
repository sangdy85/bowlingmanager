// Run: node --test tests/league-award-eligibility.test.cjs
// Covers the resident league "개인 시상 최소 참여 횟수" (awardMinGames) rule.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(relative) {
    const module = { exports: {} };
    const compiled = ts.transpileModule(fs.readFileSync(path.resolve(root, relative), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    new Function('require', 'module', 'exports', compiled)(require, module, module.exports);
    return module.exports;
}

const { isEligibleForIndividualAward, getRequiredAwardGames } = load('src/lib/league-award-eligibility.ts');

test('mid-season, players below the minimum are excluded even if they could still reach it', () => {
    // 36 games required (12 weeks), 15 weeks held, 24-week season.
    assert.equal(isEligibleForIndividualAward(33, 36, 45), false);
    assert.equal(isEligibleForIndividualAward(36, 36, 45), true);
    assert.equal(isEligibleForIndividualAward(9, 12, 30), false);
    assert.equal(isEligibleForIndividualAward(12, 12, 30), true);
});

test('before the minimum has been held, every game so far is required', () => {
    assert.equal(getRequiredAwardGames(36, 9), 9);
    assert.equal(isEligibleForIndividualAward(9, 36, 9), true);
    assert.equal(isEligibleForIndividualAward(6, 36, 9), false);
});

test('players with no games never qualify', () => {
    assert.equal(isEligibleForIndividualAward(0, 0, 0), false);
    assert.equal(isEligibleForIndividualAward(3, 0, 30), true);
});
