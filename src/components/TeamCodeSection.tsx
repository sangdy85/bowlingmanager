'use client';

import CopyButton from "./CopyButton";
import KakaoShareButton from "@/components/share/KakaoShareButton";
import { toSiteUrl } from "@/lib/site-url";

interface TeamCodeSectionProps {
    code: string;
    teamName?: string;
}

export default function TeamCodeSection({ code, teamName }: TeamCodeSectionProps) {
    return (
        // The section sits inside the team card link: keep clicks here from opening the team.
        <div className="flex items-center gap-2" style={{ flexWrap: "wrap" }} onClick={(e) => e.preventDefault()}>
            <p className="text-sm text-secondary-foreground">
                코드: <code className="font-bold text-foreground">{code}</code>
            </p>
            <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <CopyButton text={code} />
                {teamName && (
                    <KakaoShareButton
                        label="카톡 초대"
                        title={`${teamName} 동호회에 초대합니다`}
                        description="BowlingManager에서 정모 일정, 점수 기록, 시즌 순위를 함께 확인하세요."
                        url={toSiteUrl(`/invite/team/${encodeURIComponent(code)}`)}
                        buttonTitle="동호회 가입하기"
                    />
                )}
            </div>
        </div>
    );
}
