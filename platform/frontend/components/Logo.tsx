// FlameFlick brand mark: a flame whose inner core is a raised fingertip — the "flick" that orders.
interface LogoProps {
    size?: number;
    withWord?: boolean;
}

export function FlameMark({ size = 34 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="FlameFlick">
            <defs>
                <linearGradient id="ff-flame" x1="10" y1="44" x2="38" y2="4" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#FF5D2A" />
                    <stop offset="0.5" stopColor="#FF8740" />
                    <stop offset="1" stopColor="#FFB547" />
                </linearGradient>
            </defs>
            <path
                d="M24 3c2.6 6.4 11.5 11.3 11.5 22.6C35.5 36.2 30.4 44 24 44S12.5 37.4 12.5 28.6c0-5.6 2.7-9.1 5.4-11.6.4 3.3 1.7 5.6 3.7 6.9C21 15.7 21.6 9 24 3Z"
                fill="url(#ff-flame)"
            />
            {/* raised fingertip forming the flame's core */}
            <path d="M21 41V27.5a3 3 0 0 1 6 0V41" fill="none" stroke="#210F06" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M21.6 30.5h4.8" stroke="#210F06" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
        </svg>
    );
}

export default function Logo({ size = 34, withWord = true }: LogoProps) {
    return (
        <span className="brand">
            <FlameMark size={size} />
            {withWord && (
                <span className="brand__word">
                    Flame<b>Flick</b>
                </span>
            )}
        </span>
    );
}
