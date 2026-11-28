type RoundLike = { roundNumber?: number | null; tournament?: { maxParticipants?: number | null } | null };
type ParticipantLike = { registrationId: string; createdAt?: Date | string | null };

/**
 * The capacity of one round: the round's own limit when set, otherwise the tournament limit.
 * Results, lucky draw, lane assignment and lane drawing must all use this same rule,
 * otherwise a waitlisted player can get a lane but be left out of the ranking (or the reverse).
 */
export function getRoundMaxParticipants(round: RoundLike, settings: any): number {
    const value = settings?.roundMaxParticipants?.[round.roundNumber as number]
        ?? round.tournament?.maxParticipants
        ?? settings?.maxParticipants
        ?? 0;
    const max = Number(value);
    return Number.isFinite(max) && max > 0 ? Math.floor(max) : 0;
}

/** Participants beyond the capacity, in sign-up order, are on the waitlist. */
export function getWaitlistedRegistrationIds(participants: ParticipantLike[], maxParticipants: number): Set<string> {
    if (!(maxParticipants > 0)) return new Set();
    return new Set(
        [...participants]
            .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())
            .slice(maxParticipants)
            .map(p => p.registrationId),
    );
}

/** `group_3` → 3, `group_3_name_Alpha` → 3, anything else → null. */
export function entryGroupNumber(groupId: string | null | undefined): number | null {
    const match = /^group_(\d+)(?:_name_|$)/.exec(groupId || '');
    return match ? Number(match[1]) : null;
}

/** Display label for a group: its name, else its number, else null (a manual group without a name). */
export function entryGroupLabel(groupId: string | null | undefined): string | null {
    if (!groupId) return null;
    const nameIndex = groupId.indexOf('_name_');
    if (nameIndex >= 0) return groupId.slice(nameIndex + '_name_'.length) || null;
    const number = entryGroupNumber(groupId);
    return number === null ? null : `${number}조`;
}
