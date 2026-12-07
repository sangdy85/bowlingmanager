'use server';

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { parseKSTDate } from "@/lib/tournament-utils";
import { redirect } from "next/navigation";
import { verifyCenterAdmin } from "@/lib/auth-utils";
import { publishTournamentFinalResult, publishTournamentRecruitment } from "@/lib/band/publisher";
import { createKingPerfect } from '@/lib/king-perfect/service';
import { isKingPerfect } from '@/lib/king-perfect/rules';

export async function createTournament(centerId: string, formData: FormData) {
    const actorId = await verifyCenterAdmin(centerId);

    if (formData.get('customMode') === 'KING_PERFECT') {
        if (formData.get('type') !== 'CUSTOM') throw new Error('킹퍼펙트는 CUSTOM 유형이어야 합니다.');
        const id = await createKingPerfect(actorId, centerId, String(formData.get('name') || ''), String(formData.get('month') || ''), String(formData.get('requestKey') || ''));
        revalidatePath(`/centers/${centerId}`);
        redirect(`/centers/${centerId}/tournaments/${id}`);
    }

    const type = formData.get("type") as string;
    const iterationStr = formData.get("iteration") as string;
    const iteration = iterationStr ? parseInt(iterationStr) : null;

    let name = formData.get("name") as string;
    if (type === 'LEAGUE' && iteration) {
        name = `제 ${iteration}회차 상주리그`;
    }

    const description = formData.get("description") as string;
    const startDate = parseKSTDate(formData.get("startDate") as string) || new Date();
    const endDate = parseKSTDate(formData.get("endDate") as string) || startDate;
    const maxParticipantsStr = formData.get("maxParticipants") as string;
    const maxParticipants = maxParticipantsStr ? parseInt(maxParticipantsStr) : 0;

    // Validation for CHAMP and EVENT types
    if ((type === 'CHAMP' || type === 'EVENT') && maxParticipants <= 0) {
        throw new Error("참가 정원(최대 인원)을 1명 이상 입력해 주세요.");
    }

    const leagueDayStr = formData.get("leagueDay") as string;
    const leagueDay = leagueDayStr ? parseInt(leagueDayStr) : null;
    const leagueTime = formData.get("leagueTime") as string;

    // Champ specific settings
    const settingsObj: any = {};
    if (type === 'CHAMP') {
        settingsObj.startDateText = formData.get("startDateText");
        settingsObj.gameCount = formData.get("gameCount") ? parseInt(formData.get("gameCount") as string) : 3;
        settingsObj.gameMethod = `올핀 ${settingsObj.gameCount}게임 진행`;
        settingsObj.target = formData.get("target");
        settingsObj.entryFeeText = formData.get("entryFeeText");
        settingsObj.bankAccount = formData.get("bankAccount");
        settingsObj.handicapInfo = formData.get("handicapInfo");
        settingsObj.minusHandicapInfo = formData.get("minusHandicapInfo");
        settingsObj.pattern = formData.get("pattern");
        settingsObj.hasGrandFinale = formData.get("hasGrandFinale");
    } else if (type === 'EVENT') {
        settingsObj.gameMode = formData.get("gameMode"); // INDIVIDUAL, TEAM_2, etc.
        settingsObj.gameCount = formData.get("gameCount") ? parseInt(formData.get("gameCount") as string) : 3;
        const requestedGroupCount = Number(formData.get("groupCount") ?? 1);
        if (!Number.isSafeInteger(requestedGroupCount) || requestedGroupCount < 1 || requestedGroupCount > 12) {
            throw new Error("조 수는 1~12개 사이로 선택해 주세요.");
        }
        settingsObj.groupCount = requestedGroupCount;
        const requestedRankingPolicy = String(formData.get("rankingPolicy") ?? "DEDUP_BEST");
        if (!["DEDUP_BEST", "DEDUP_IF_ALL_GROUPS", "TOP3_UNIQUE", "ALLOW_DUPLICATES"].includes(requestedRankingPolicy)) {
            throw new Error("통합 순위의 중복 처리 방식을 확인해 주세요.");
        }
        settingsObj.rankingPolicy = requestedRankingPolicy;
        settingsObj.gameMethod = `올핀 ${settingsObj.gameCount}게임 진행`;
        settingsObj.target = formData.get("target");
        settingsObj.entryFeeText = formData.get("entryFeeText");
        settingsObj.bankAccount = formData.get("bankAccount");
        settingsObj.handicapInfo = formData.get("handicapInfo");
        settingsObj.pattern = formData.get("pattern");
        settingsObj.registrationStart = formData.get("registrationStart");

        // Multi-person team validation for maxParticipants
        const gameMode = settingsObj.gameMode;
        if (gameMode && gameMode.startsWith('TEAM_')) {
            const teamSize = parseInt(gameMode.split('_')[1]);
            if (maxParticipants % teamSize !== 0) {
                throw new Error(`${teamSize}인조 경기는 참가 정원이 ${teamSize}의 배수여야 합니다. (입력값: ${maxParticipants})`);
            }
        }
    }
    const settings = Object.keys(settingsObj).length > 0 ? JSON.stringify(settingsObj) : null;

    const tournament = await prisma.tournament.create({
        data: {
            name,
            description,
            type,
            iteration,
            startDate,
            endDate: type === 'EVENT' ? startDate : endDate, // For EVENT, end date is same as start
            maxParticipants,
            leagueDay,
            leagueTime,
            settings,
            centerId,
            status: 'PLANNING',
        } as any,
    });

    // Handle CHAMPS round creation
    if (type === 'CHAMP') {
        const roundCountStr = formData.get("roundCount") as string;
        const roundCount = roundCountStr ? parseInt(roundCountStr) : 1;

        if (roundCount > 0) {
            const roundsData = Array.from({ length: roundCount }, (_, i) => ({
                tournamentId: tournament.id,
                roundNumber: i + 1,
            }));

            await (prisma.leagueRound as any).createMany({
                data: roundsData
            });
        }
    } else if (type === 'EVENT') {
        const groupCount = settingsObj.groupCount as number;
        const rounds = await prisma.$transaction(async (tx) => {
            const createdRounds = await Promise.all(Array.from({ length: groupCount }, (_, index) =>
                (tx.leagueRound as any).create({ data: {
                tournamentId: tournament.id,
                roundNumber: index + 1,
                date: startDate,
                registrationStart: parseKSTDate(settingsObj.registrationStart),
            } })),
            );
            return createdRounds;
        });

        revalidatePath(`/centers/${centerId}`);
        // Multi-group events need the overview so managers can see every group's four management entries.
        if (groupCount > 1) {
            redirect(`/centers/${centerId}/tournaments/${tournament.id}`);
        }
        // Preserve the original one-group flow.
        redirect(`/centers/${centerId}/tournaments/${tournament.id}/rounds/${rounds[0].id}?tab=settings`);
        return;
    }

    revalidatePath(`/centers/${centerId}`);
    redirect(`/centers/${centerId}/tournaments/${tournament.id}`);
}

export async function updateTournamentStatus(tournamentId: string, status: string) {
    const allowedStatuses = new Set(['PLANNING', 'OPEN', 'JOINING', 'ONGOING', 'FINISHED']);
    if (!allowedStatuses.has(status)) throw new Error('Invalid tournament status');

    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: { centerId: true, status: true, type: true, settings: true }
    });

    if (!tournament) throw new Error("Tournament not found");
    const actorId = await verifyCenterAdmin(tournament.centerId);
    if (isKingPerfect(tournament.type, tournament.settings)) throw new Error('킹퍼펙트 상태는 전용 일정운영에서 변경하세요.');

    await prisma.tournament.update({
        where: { id: tournamentId },
        data: { status },
    });

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
    revalidatePath(`/centers/${tournament.centerId}`);

    let band = null;
    try {
        const opened = tournament.status === 'PLANNING' && ['OPEN', 'JOINING'].includes(status);
        const finished = tournament.status !== 'FINISHED' && status === 'FINISHED';
        // League results are explicitly posted by week; changing its overall
        // tournament status must never trigger a second generic BAND post.
        const eligibleAutoType = tournament.type === 'CHAMP' || tournament.type === 'EVENT';
        if (eligibleAutoType && opened) band = await publishTournamentRecruitment({ tournamentId, requestedById: actorId });
        if (eligibleAutoType && finished) band = await publishTournamentFinalResult({ tournamentId, requestedById: actorId });
    } catch {
        band = { status: 'FAILED' as const, message: '대회 상태는 변경했지만 BAND 게시를 처리하지 못했습니다.' };
    }

    return { success: true, band };
}

export async function deleteTournament(tournamentId: string) {
    let centerId: string | null = null;
    try {
        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            select: { centerId: true, name: true }
        });

        if (!tournament) throw new Error("Tournament not found");
        centerId = tournament.centerId;
        await verifyCenterAdmin(tournament.centerId);

        await prisma.tournament.delete({
            where: { id: tournamentId },
        });
    } catch (error: any) {
        console.error("Tournament deletion failed.");
        throw error;
    }

    if (centerId) {
        revalidatePath(`/centers/${centerId}`);
        redirect(`/centers/${centerId}`);
    }
}

export async function updateTournamentDescription(tournamentId: string, description: string) {
    const tournament = (await (prisma.tournament as any).findUnique({
        where: { id: tournamentId },
        select: { centerId: true }
    })) as any;

    if (!tournament) throw new Error("Tournament not found");
    await verifyCenterAdmin(tournament.centerId);

    await (prisma.tournament as any).update({
        where: { id: tournamentId },
        data: { description },
    });

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
}

export async function uploadTournamentAttachment(tournamentId: string, formData: FormData) {
    const tournament = (await (prisma.tournament as any).findUnique({
        where: { id: tournamentId },
        select: { centerId: true }
    })) as any;

    if (!tournament) throw new Error("Tournament not found");
    await verifyCenterAdmin(tournament.centerId);

    const name = formData.get("name") as string;
    const url = formData.get("url") as string;
    const type = formData.get("type") as string;
    const size = parseInt(formData.get("size") as string) || null;

    await (prisma as any).tournamentAttachment.create({
        data: {
            name,
            url,
            type,
            size,
            tournamentId,
        },
    });

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
}

export async function deleteTournamentAttachment(attachmentId: string) {
    const attachment = (await (prisma as any).tournamentAttachment.findUnique({
        where: { id: attachmentId },
        include: { tournament: true }
    })) as any;

    if (!attachment) throw new Error("Attachment not found");
    await verifyCenterAdmin(attachment.tournament.centerId);

    await (prisma as any).tournamentAttachment.delete({
        where: { id: attachmentId },
    });

    revalidatePath(`/centers/${attachment.tournament.centerId}/tournaments/${attachment.tournamentId}`);
}

export async function updateGrandFinaleSettings(tournamentId: string, grandFinaleSettings: any) {
    const tournament = await (prisma.tournament as any).findUnique({
        where: { id: tournamentId },
        select: { centerId: true, settings: true, type: true }
    });

    if (!tournament) throw new Error("Tournament not found");
    await verifyCenterAdmin(tournament.centerId);

    const currentSettings = tournament.settings ? JSON.parse(tournament.settings) : {};
    if (isKingPerfect(tournament.type, tournament.settings)) throw new Error('킹퍼펙트 설정은 전용 화면에서 변경하세요.');
    const newSettings = {
        ...currentSettings,
        ...grandFinaleSettings
    };

    await (prisma.tournament as any).update({
        where: { id: tournamentId },
        data: { settings: JSON.stringify(newSettings) },
    });

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
    return { success: true };
}

export async function updateTournamentBasicInfo(tournamentId: string, formData: FormData) {
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: { centerId: true, type: true, settings: true, startDate: true }
    });

    if (!tournament) throw new Error("Tournament not found");
    await verifyCenterAdmin(tournament.centerId);
    if (isKingPerfect(tournament.type, tournament.settings)) throw new Error('킹퍼펙트 설정은 전용 화면에서 변경하세요.');

    const name = formData.get("name") as string;
    const startDateRaw = formData.get("startDate") as string;
    const startDate = (startDateRaw && startDateRaw.trim()) ? parseKSTDate(startDateRaw) : tournament.startDate;

    if (!startDate || isNaN(new Date(startDate).getTime())) {
        throw new Error("올바른 대회 시작 날짜를 입력해주세요.");
    }

    const maxParticipants = parseInt(formData.get("maxParticipants") as string);

    // Validation for CHAMP and EVENT types
    if ((tournament.type === 'CHAMP' || tournament.type === 'EVENT') && (isNaN(maxParticipants) || maxParticipants <= 0)) {
        throw new Error("참가 정원(최대 인원)을 1명 이상 입력해 주세요.");
    }

    const data: any = {
        name,
        startDate,
        maxParticipants: isNaN(maxParticipants) ? 0 : maxParticipants,
    };

    if (tournament.type === 'EVENT' || tournament.type === 'CHAMP') {
        const currentSettings = tournament.settings ? JSON.parse(tournament.settings) : {};
        const newSettings = {
            ...currentSettings,
        };

        if (tournament.type === 'EVENT') {
            newSettings.gameMode = formData.get("gameMode");
            const rankingPolicy = String(formData.get("rankingPolicy") ?? newSettings.rankingPolicy ?? "DEDUP_BEST");
            if (!["DEDUP_BEST", "DEDUP_IF_ALL_GROUPS", "TOP3_UNIQUE", "ALLOW_DUPLICATES"].includes(rankingPolicy)) {
                throw new Error("통합 순위의 중복 처리 방식을 확인해 주세요.");
            }
            newSettings.rankingPolicy = rankingPolicy;
            newSettings.gameCount = formData.get("gameCount") ? parseInt(formData.get("gameCount") as string) : 3;
            newSettings.gameMethod = `올핀 ${formData.get("gameCount")}게임 진행`;
            newSettings.target = formData.get("target");
            newSettings.entryFeeText = formData.get("entryFeeText");
            newSettings.bankAccount = formData.get("bankAccount");
            newSettings.handicapInfo = formData.get("handicapInfo");
            newSettings.pattern = formData.get("pattern");
            newSettings.registrationStart = formData.get("registrationStart") ? parseKSTDate(formData.get("registrationStart") as string) : currentSettings.registrationStart;
        } else if (tournament.type === 'CHAMP') {
            newSettings.gameMode = formData.get("gameMode");
            newSettings.startDateText = formData.get("startDateText") || currentSettings.startDateText;
            newSettings.gameCount = formData.get("gameCount") ? parseInt(formData.get("gameCount") as string) : 3;
            newSettings.gameMethod = `올핀 ${newSettings.gameCount}게임 진행`;
            newSettings.target = formData.get("target");
            newSettings.entryFeeText = formData.get("entryFeeText");
            newSettings.bankAccount = formData.get("bankAccount");
            newSettings.handicapInfo = formData.get("handicapInfo");
            newSettings.pattern = formData.get("pattern");
            newSettings.registrationStart = formData.get("registrationStart") ? parseKSTDate(formData.get("registrationStart") as string) : currentSettings.registrationStart;

            // New minus handicap settings
            newSettings.minusHandicapRank1 = formData.get("minusHandicapRank1") ? parseInt(formData.get("minusHandicapRank1") as string) : 0;
            newSettings.minusHandicapRank2 = formData.get("minusHandicapRank2") ? parseInt(formData.get("minusHandicapRank2") as string) : 0;
            newSettings.minusHandicapRank3 = formData.get("minusHandicapRank3") ? parseInt(formData.get("minusHandicapRank3") as string) : 0;
            newSettings.minusHandicapFemale = formData.get("minusHandicapFemale") ? parseInt(formData.get("minusHandicapFemale") as string) : 0;
        }

        // Multi-person team validation for maxParticipants
        const gameMode = newSettings.gameMode;
        if (gameMode && gameMode.startsWith('TEAM_')) {
            const teamSize = parseInt(gameMode.split('_')[1]);
            if (maxParticipants % teamSize !== 0) {
                throw new Error(`${teamSize}인조 경기는 참가 정원이 ${teamSize}의 배수여야 합니다. (입력값: ${maxParticipants})`);
            }
        }

        data.settings = JSON.stringify(newSettings);

        // Also update the associate round date/registrationStart for EVENT
        if (tournament.type === 'EVENT') {
            const rounds = await (prisma.leagueRound as any).findMany({
                where: { tournamentId }
            });

            if (rounds.length > 0) {
                await (prisma.leagueRound as any).update({
                    where: { id: rounds[0].id },
                    data: {
                        date: startDate,
                        registrationStart: newSettings.registrationStart,
                    }
                });
            }
        }
    }

    await prisma.tournament.update({
        where: { id: tournamentId },
        data,
    });

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
    return { success: true };
}

const CHAMP_ROUND_LIMIT = 100;

/**
 * Edit a CHAMP tournament after creation: period, round count (add or remove trailing empty rounds),
 * and the detailed guideline fields shown in "상세 요강 안내". Returns a result instead of throwing so
 * the manager sees the real reason in production.
 */
export async function updateChampTournamentInfo(tournamentId: string, formData: FormData): Promise<{ success: boolean; message?: string; addedRounds?: number; removedRounds?: number }> {
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: {
            centerId: true, type: true, settings: true,
            leagueRounds: {
                select: {
                    id: true, roundNumber: true, luckyDrawResult: true,
                    _count: { select: { participants: true, individualScores: true, rawScores: true, matchups: true, bandPosts: true } },
                },
                orderBy: { roundNumber: 'asc' },
            },
        },
    });
    if (!tournament) return { success: false, message: '대회를 찾을 수 없습니다.' };
    await verifyCenterAdmin(tournament.centerId);
    if (tournament.type !== 'CHAMP') return { success: false, message: '챔프전 대회만 이 화면에서 수정할 수 있습니다.' };

    const text = (key: string) => {
        const value = formData.get(key);
        return typeof value === 'string' ? value.trim() : '';
    };

    const name = text('name');
    if (!name) return { success: false, message: '대회 명칭을 입력해 주세요.' };

    const startDate = parseKSTDate(text('startDate'));
    const endDate = parseKSTDate(text('endDate'));
    if (!startDate || !endDate) return { success: false, message: '시작 일자와 종료 일자를 입력해 주세요.' };
    if (endDate.getTime() < startDate.getTime()) return { success: false, message: '종료 일자는 시작 일자보다 빠를 수 없습니다.' };

    const maxParticipants = Number(text('maxParticipants'));
    if (!Number.isSafeInteger(maxParticipants) || maxParticipants <= 0) {
        return { success: false, message: '참가 정원(최대 인원)을 1명 이상 입력해 주세요.' };
    }

    const leagueTime = text('leagueTime');
    if (leagueTime && !/^\d{2}:\d{2}$/.test(leagueTime)) return { success: false, message: '대회 시간을 확인해 주세요.' };

    const gameCount = Number(text('gameCount') || '3');
    if (!Number.isSafeInteger(gameCount) || gameCount < 1 || gameCount > 5) return { success: false, message: '게임 수는 1~5게임 중에서 선택해 주세요.' };

    const hasGrandFinale = text('hasGrandFinale') || 'NONE';
    if (!['NONE', 'CUMULATIVE', 'WINNERS'].includes(hasGrandFinale)) return { success: false, message: '왕중왕전 진행 여부를 확인해 주세요.' };

    const roundCount = Number(text('roundCount'));
    if (!Number.isSafeInteger(roundCount) || roundCount < 1 || roundCount > CHAMP_ROUND_LIMIT) {
        return { success: false, message: `경기 회차 수는 1~${CHAMP_ROUND_LIMIT} 사이로 입력해 주세요.` };
    }

    let currentSettings: any = {};
    try { currentSettings = tournament.settings ? JSON.parse(tournament.settings) : {}; } catch { currentSettings = {}; }

    const rounds = tournament.leagueRounds;
    const roundHasData = (r: typeof rounds[number]) =>
        r._count.participants > 0 || r._count.individualScores > 0 || r._count.rawScores > 0 ||
        r._count.matchups > 0 || r._count.bandPosts > 0 || Boolean(r.luckyDrawResult);
    const anyScores = rounds.some(r => r._count.individualScores > 0 || r._count.rawScores > 0);

    const previousGameCount = Number(currentSettings.gameCount) || 3;
    if (gameCount !== previousGameCount && anyScores) {
        return { success: false, message: '이미 점수가 입력된 회차가 있어 게임 수는 바꿀 수 없습니다. (기존 점수 보호)' };
    }

    // Rounds above the new count are removed only when they hold no participants, scores or posts.
    const toRemove = rounds.filter(r => r.roundNumber > roundCount);
    const blocked = toRemove.filter(roundHasData);
    if (blocked.length > 0) {
        const lowestKeep = Math.max(...blocked.map(r => r.roundNumber));
        return {
            success: false,
            message: `${blocked.map(r => `${r.roundNumber}회차`).join(', ')}에 참가자나 점수 기록이 있어 삭제할 수 없습니다. 회차 수는 ${lowestKeep} 이상으로 입력해 주세요.`,
        };
    }
    const existingNumbers = new Set(rounds.map(r => r.roundNumber));
    const toAdd: number[] = [];
    for (let n = 1; n <= roundCount; n++) if (!existingNumbers.has(n)) toAdd.push(n);

    const newSettings = {
        ...currentSettings,
        startDateText: text('startDateText'),
        gameCount,
        gameMethod: `올핀 ${gameCount}게임 진행`,
        target: text('target'),
        entryFeeText: text('entryFeeText'),
        bankAccount: text('bankAccount'),
        handicapInfo: text('handicapInfo'),
        minusHandicapInfo: text('minusHandicapInfo'),
        pattern: text('pattern'),
        hasGrandFinale,
    };

    try {
    await prisma.$transaction(async (tx) => {
        await tx.tournament.update({
            where: { id: tournamentId },
            data: {
                name,
                startDate,
                endDate,
                maxParticipants,
                leagueTime: leagueTime || null,
                description: formData.has('description') ? text('description') : undefined,
                settings: JSON.stringify(newSettings),
            },
        });
        if (toRemove.length > 0) {
            // Re-check inside the transaction so a sign-up that lands meanwhile is never deleted.
            const deleted = await tx.leagueRound.deleteMany({
                where: {
                    id: { in: toRemove.map(r => r.id) },
                    luckyDrawResult: null,
                    participants: { none: {} },
                    individualScores: { none: {} },
                    rawScores: { none: {} },
                    matchups: { none: {} },
                    bandPosts: { none: {} },
                },
            });
            if (deleted.count !== toRemove.length) throw new Error('ROUND_CHANGED');
        }
        if (toAdd.length > 0) {
            await tx.leagueRound.createMany({ data: toAdd.map(roundNumber => ({ tournamentId, roundNumber })) });
        }
    });
    } catch (error: any) {
        if (error?.message === 'ROUND_CHANGED') {
            return { success: false, message: '삭제하려던 회차에 방금 참가 신청이나 기록이 생겼습니다. 새로고침 후 다시 시도해 주세요.' };
        }
        throw error;
    }

    revalidatePath(`/centers/${tournament.centerId}/tournaments/${tournamentId}`);
    revalidatePath(`/centers/${tournament.centerId}`);
    return { success: true, addedRounds: toAdd.length, removedRounds: toRemove.length };
}
