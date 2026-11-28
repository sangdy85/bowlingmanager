import { PUBLIC_ORIGIN } from './public-web';
export type ResultShareTarget = {
  kind: 'team' | 'individual' | 'round' | 'finale' | 'king';
  centerId: string; tournamentId: string; roundId?: string; editionId?: string;
};
export type ResultVisibility = 'public' | 'restricted';

export function resultShareUrl(target: ResultShareTarget): string {
  const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
  if (!target || !id(target.centerId) || !id(target.tournamentId)) return '';
  const base = `${PUBLIC_ORIGIN}/centers/${target.centerId}/tournaments/${target.tournamentId}`;
  switch (target.kind) {
    case 'team': return base + '/leaderboard';
    case 'individual': return base + '/individual-leaderboard';
    case 'finale': return base + '/grand-finale-leaderboard';
    case 'round': return id(target.roundId) ? base + '/rounds/' + target.roundId + '/results' : '';
    case 'king': return id(target.editionId) ? base + '?edition=' + target.editionId : '';
    default: return '';
  }
}

export function resultAnalyticsMarker(kind: ResultShareTarget['kind']) {
  return ({ team: 'team_results', individual: 'individual_results', round: 'round_results', finale: 'finale_results', king: 'king_results' } as const)[kind];
}
