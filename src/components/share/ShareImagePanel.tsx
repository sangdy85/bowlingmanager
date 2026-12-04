'use client';

import { useEffect, useRef, useState } from "react";
import styles from "@/components/club/club.module.css";
import KakaoSymbol from "@/components/auth/KakaoSymbol";
import { bandShareImageFiles, createShareTableImages, saveBandShareImage, type BandShareImage } from "@/lib/band/share-images";
import type { BandShareTable } from "@/lib/band/share-table";
import { kakaoJsKey, shareImageToKakaoTalk, toSiteUrl } from "@/lib/kakao-share";
import { stampShareImages } from "@/lib/share/stamp";

type Props = {
    /** Built when the user asks for the image, so it always reflects what is on screen. */
    table: () => BandShareTable;
    /** Page the QR code and the share links open (a site path or URL). */
    pagePath: string;
    /** Title used for the KakaoTalk card and the share sheet. */
    shareTitle: string;
    shareDescription: string;
    buttonLabel?: string;
};

/**
 * "이미지로 공유" for club screens: renders the table as PNG pages stamped with the site
 * address and a QR code, then hands them to the phone's share sheet (KakaoTalk, BAND, …),
 * KakaoTalk (image uploaded to Kakao) or a download.
 */
export default function ShareImagePanel({ table, pagePath, shareTitle, shareDescription, buttonLabel = "이미지로 공유" }: Props) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [images, setImages] = useState<BandShareImage[]>([]);
    const [files, setFiles] = useState<File[]>([]);
    const [message, setMessage] = useState("");
    const [canNativeShare, setCanNativeShare] = useState(false);
    const sequence = useRef(0);
    const pageUrl = toSiteUrl(pagePath);
    const shareText = `${shareTitle}\n${pageUrl}`;

    useEffect(() => {
        if (!files.length || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
            setCanNativeShare(false);
            return;
        }
        try { setCanNativeShare(navigator.canShare({ files, text: shareText })); } catch { setCanNativeShare(false); }
    }, [files, shareText]);

    const prepare = async () => {
        const request = ++sequence.current;
        setOpen(true);
        setBusy(true);
        setMessage("");
        setImages([]);
        setFiles([]);
        try {
            const pages = await stampShareImages(await createShareTableImages(table()), pageUrl);
            if (request !== sequence.current) return;
            setImages(pages);
            setFiles(bandShareImageFiles(pages));
        } catch (error) {
            if (request === sequence.current) setMessage(error instanceof Error && error.message ? error.message : "이미지를 만들지 못했습니다. 다시 시도해주세요.");
        } finally {
            if (request === sequence.current) setBusy(false);
        }
    };

    const nativeShare = async () => {
        // Files are prepared before this click so the share sheet keeps the user's gesture.
        try {
            await navigator.share({ files, title: shareTitle, text: shareText });
            setMessage("공유 창으로 보냈습니다. 카카오톡이나 BAND를 골라 올려주세요.");
        } catch (error) {
            setMessage(error instanceof Error && error.name === "AbortError" ? "공유를 취소했습니다." : "공유하지 못했습니다. 이미지를 저장해서 직접 올려주세요.");
        }
    };

    const save = async () => {
        for (const image of images) {
            saveBandShareImage(image);
            await new Promise((resolve) => window.setTimeout(resolve, 300));
        }
        setMessage(images.length > 1 ? `이미지 ${images.length}장을 저장했습니다.` : "이미지를 저장했습니다. 카카오톡·BAND에 사진으로 올려주세요.");
    };

    const kakao = async () => {
        if (!files[0]) return;
        try {
            await shareImageToKakaoTalk(files[0], { title: shareTitle, description: shareDescription, url: pageUrl, buttonTitle: "볼링매니저에서 보기" });
        } catch {
            setMessage("카카오톡 공유를 열지 못했습니다. 이미지를 저장해서 보내주세요.");
        }
    };

    if (!open) {
        return (
            <button type="button" className={styles.button} onClick={prepare}>📷 {buttonLabel}</button>
        );
    }

    return (
        <div className={styles.account} role="group" aria-label={buttonLabel}>
            <div className={styles.spread}>
                <strong>{busy ? "이미지 만드는 중…" : images.length ? `공유 이미지 ${images.length}장` : buttonLabel}</strong>
                <button type="button" className={styles.button} onClick={() => { sequence.current++; setOpen(false); setBusy(false); }} aria-label="닫기">✕</button>
            </div>
            {images.length > 0 && (
                <div className={styles.row} style={{ marginTop: "0.5rem", overflowX: "auto", flexWrap: "nowrap" }}>
                    {images.map((image) => (
                        // Data URL generated on this device.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={image.name} src={image.dataUrl} alt={`${shareTitle} 공유 이미지`}
                            style={{ height: 160, width: "auto", borderRadius: "0.4rem", border: "1px solid var(--border, #e2e8f0)" }} />
                    ))}
                </div>
            )}
            {images.length > 0 && (
                <div className={styles.row} style={{ marginTop: "0.6rem" }}>
                    {canNativeShare && (
                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={nativeShare}>공유하기 (카톡·밴드)</button>
                    )}
                    {kakaoJsKey() && (
                        <button type="button" className="btn btn-kakao" onClick={kakao}
                            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <KakaoSymbol size={16} />카카오톡 공유
                        </button>
                    )}
                    <button type="button" className={styles.button} onClick={save}>이미지 저장</button>
                </div>
            )}
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.5rem 0 0" }}>
                이미지 아래에 사이트 주소와 QR 코드가 들어갑니다. BAND는 {canNativeShare ? "‘공유하기’에서 고르거나 " : ""}이미지를 저장해 사진으로 올려주세요.
            </p>
            {message && <p role="status" className={styles.small} style={{ margin: "0.4rem 0 0" }}>{message}</p>}
        </div>
    );
}
