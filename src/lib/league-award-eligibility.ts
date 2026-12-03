// Who may receive an individual award (개인 에버 / 시리즈 / 단게임) in a resident league.
//
// `awardMinGames` is the admin setting "개인 시상 최소 참여 횟수" and is counted in games
// (1 week = 3 games). A player qualifies once they have bowled at least that many games.
// Early in the season, before that many games have even been held, the bar is every game
// held so far, so the weekly report still has award winners from week 1.
export function getRequiredAwardGames(awardMinGames: number | null | undefined, gamesHeldSoFar: number) {
    const minGames = Math.max(0, Math.floor(Number(awardMinGames) || 0));
    return Math.min(minGames, Math.max(0, gamesHeldSoFar));
}

export function isEligibleForIndividualAward(playerGames: number, awardMinGames: number | null | undefined, gamesHeldSoFar: number) {
    if (playerGames <= 0) return false;
    return playerGames >= getRequiredAwardGames(awardMinGames, gamesHeldSoFar);
}
