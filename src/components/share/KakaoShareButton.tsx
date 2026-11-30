'use client';

import { useState } from "react";
import KakaoSymbol from "@/components/auth/KakaoSymbol";
import { kakaoJsKey, shareToKakaoTalk, type KakaoShareContent } from "@/lib/kakao-share";

type Props = KakaoShareContent & {
    label?: string;
    className?: string;
};

/** "카카오톡 공유" button. Renders nothing when the Kakao JS key is not configured. */
export default function KakaoShareButton({ label = "카카오톡 공유", className, ...content }: Props) {
    const [isSharing, setIsSharing] = useState(false);
    const [failed, setFailed] = useState(false);

    if (!kakaoJsKey()) return null;

    const handleShare = async () => {
        if (isSharing) return;
        setIsSharing(true);
        setFailed(false);
        try {
            await shareToKakaoTalk(content);
        } catch (error) {
            console.error("KakaoTalk share failed", error);
            setFailed(true);
        } finally {
            setIsSharing(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleShare}
            disabled={isSharing}
            className={className ?? "btn btn-kakao"}
            title={failed ? "카카오톡 공유를 열지 못했습니다. 잠시 후 다시 시도해주세요." : "카카오톡으로 공유"}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4 }}
        >
            <KakaoSymbol size={16} />
            {failed ? "다시 시도" : label}
        </button>
    );
}
