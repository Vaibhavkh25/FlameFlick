// FlameFlick — runtime configuration (public values only; secrets live on the API server)
const num = (v: string | undefined, fallback: number) => {
    const n = Number(v);
    return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export const config = {
    apiUrl: (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, ''),
    gestureWsUrl: process.env.NEXT_PUBLIC_GESTURE_WS_URL || 'ws://127.0.0.1:8765',
    cameraUrl: (process.env.NEXT_PUBLIC_CAMERA_URL || 'http://127.0.0.1:8766').replace(/\/+$/, ''),
    currencySymbol: process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || '₹',
    platformFee: num(process.env.NEXT_PUBLIC_PLATFORM_FEE, 2),
    taxPercent: num(process.env.NEXT_PUBLIC_TAX_PERCENT, 5),
};

export function formatMoney(amount: number): string {
    const rounded = Math.round(amount * 100) / 100;
    const text = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(2);
    return `${config.currencySymbol}${text}`;
}
