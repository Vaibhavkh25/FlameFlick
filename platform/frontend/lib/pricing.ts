// FlameFlick — cart pricing (mirror of platform/backend/src/utils/pricing.ts).
// The API recomputes totals server-side; this copy drives the UI and offline demo mode.
import { config } from './config';

export const PROMO_CODES: Record<string, { description: string; percent?: number; flat?: number; maxDiscount?: number; minSubtotal?: number }> = {
    FLAME10: { description: '10% off, up to 50', percent: 10, maxDiscount: 50 },
    WELCOME25: { description: '25 off orders of 150 or more', flat: 25, minSubtotal: 150 },
};

export const MAX_QTY_PER_ITEM = 20;

export interface Totals {
    subtotal: number;
    discount: number;
    platformFee: number;
    tax: number;
    total: number;
    promoCode: string | null;
    promoError: string | null;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function evaluatePromo(code: string | null | undefined, subtotal: number) {
    if (!code || !code.trim()) return { discount: 0, error: null as string | null, code: null as string | null };
    const normalized = code.trim().toUpperCase();
    const rule = PROMO_CODES[normalized];
    if (!rule) return { discount: 0, error: `Promo code ${normalized} is not valid`, code: null };
    if (rule.minSubtotal && subtotal < rule.minSubtotal) {
        return { discount: 0, error: `${normalized} needs a subtotal of at least ${rule.minSubtotal}`, code: null };
    }
    let discount = rule.percent ? (subtotal * rule.percent) / 100 : rule.flat ?? 0;
    if (rule.maxDiscount !== undefined) discount = Math.min(discount, rule.maxDiscount);
    discount = Math.min(discount, subtotal);
    return { discount: round2(discount), error: null, code: normalized };
}

export function computeTotals(
    lines: { price: number; quantity: number }[],
    promoCode?: string | null,
    cfg: { platformFee: number; taxPercent: number } = config,
): Totals {
    const subtotal = round2(lines.reduce((s, l) => s + l.price * l.quantity, 0));
    const promo = evaluatePromo(promoCode, subtotal);
    const platformFee = subtotal > 0 ? round2(cfg.platformFee) : 0;
    const taxable = Math.max(0, subtotal - promo.discount);
    const tax = round2((taxable * cfg.taxPercent) / 100);
    return { subtotal, discount: promo.discount, platformFee, tax, total: round2(taxable + platformFee + tax), promoCode: promo.code, promoError: promo.error };
}
