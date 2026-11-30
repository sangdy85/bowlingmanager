/** Kakao speech-bubble symbol, drawn per the Kakao Login design guide (black on #FEE500). */
export default function KakaoSymbol({ size = 18 }: { size?: number }) {
    return (
        <svg className="social-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <path
                fill="#000000"
                d="M12 3C6.48 3 2 6.54 2 10.9c0 2.8 1.86 5.27 4.66 6.67l-.95 3.48c-.08.3.26.55.52.38l4.15-2.74c.53.07 1.06.11 1.62.11 5.52 0 10-3.54 10-7.9S17.52 3 12 3Z"
            />
        </svg>
    );
}
