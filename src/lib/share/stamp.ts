'use client';

import type { BandShareImage } from '@/lib/band/share-images';
import { SITE_ORIGIN } from '@/lib/site-url';

/** Host name printed on every shared image, e.g. "bowlingmanager.co.kr". */
export const SITE_DISPLAY_HOST = new URL(SITE_ORIGIN).hostname.replace(/^www\./, '');

const MAX_CANVAS_SIDE = 8192;

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
        image.src = src;
    });
}

/** Only https links on the site's own origin go into the QR code; anything else falls back to the home page. */
export function shareQrUrl(url: string | null | undefined): string {
    if (!url) return SITE_ORIGIN + '/';
    try {
        const parsed = new URL(url, SITE_ORIGIN);
        return parsed.origin === SITE_ORIGIN ? parsed.toString() : SITE_ORIGIN + '/';
    } catch {
        return SITE_ORIGIN + '/';
    }
}

/**
 * Adds a footer band to a PNG: the site address on the left and a QR code that opens
 * `url` on the right, so an image passed around KakaoTalk or BAND still leads back here.
 */
export async function stampShareImage(image: BandShareImage, url?: string | null): Promise<BandShareImage> {
    const source = await loadImage(image.dataUrl);
    const width = source.naturalWidth;
    // Footer scales with the image so it reads the same on a phone whatever the source width.
    const unit = Math.max(1, width / 1000);
    const footer = Math.round(150 * unit);
    if (source.naturalHeight + footer > MAX_CANVAS_SIDE) return image;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = source.naturalHeight + footer;
    const context = canvas.getContext('2d');
    if (!context) return image;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0);

    const top = source.naturalHeight;
    context.fillStyle = '#10283e';
    context.fillRect(0, top, width, footer);

    const target = shareQrUrl(url);
    const QRCode = await import('qrcode');
    const qrSize = Math.round(118 * unit);
    const qrData = await QRCode.toDataURL(target, { width: qrSize, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#10283eff', light: '#ffffffff' } });
    const qr = await loadImage(qrData);
    const padding = Math.round((footer - qrSize) / 2);
    const qrX = width - padding - qrSize;
    context.fillStyle = '#ffffff';
    context.fillRect(qrX - 4 * unit, top + padding - 4 * unit, qrSize + 8 * unit, qrSize + 8 * unit);
    context.drawImage(qr, qrX, top + padding, qrSize, qrSize);

    const textX = Math.round(40 * unit);
    const maxText = qrX - textX - 24 * unit;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillStyle = '#93c5fd';
    context.font = `bold ${Math.round(20 * unit)}px Arial, "Malgun Gothic", sans-serif`;
    context.fillText('볼링매니저 BowlingManager', textX, top + footer * 0.34, maxText);
    context.fillStyle = '#ffffff';
    context.font = `900 ${Math.round(40 * unit)}px Arial, "Malgun Gothic", sans-serif`;
    context.fillText(SITE_DISPLAY_HOST, textX, top + footer * 0.64, maxText);
    context.fillStyle = '#cbd5e1';
    context.font = `${Math.round(18 * unit)}px Arial, "Malgun Gothic", sans-serif`;
    context.fillText('QR을 스캔하면 바로 확인할 수 있어요 · 점수 기록, 레인 추첨, 시즌 순위', textX, top + footer * 0.86, maxText);

    return { name: image.name, dataUrl: canvas.toDataURL('image/png') };
}

export async function stampShareImages(images: BandShareImage[], url?: string | null): Promise<BandShareImage[]> {
    if (typeof document !== 'undefined' && document.fonts) await document.fonts.ready;
    const stamped: BandShareImage[] = [];
    for (const image of images) stamped.push(await stampShareImage(image, url));
    return stamped;
}
