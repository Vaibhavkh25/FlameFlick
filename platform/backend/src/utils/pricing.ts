// FlameFlick — order pricing (authoritative, server-side).
// The frontend mirrors this logic in platform/frontend/lib/pricing.ts for display
// and for its offline demo mode; the API never trusts client-computed totals.

export interface PromoRule {
    code: string;
    description: string;
    percent?: number; // percentage off the subtotal
    flat?: number; // flat amount off
    maxDiscount?: number;
    minSubtotal?: number;
}

export const PROMO_CODES: Record<string, PromoRule> = {
    FLAME10: { code: 'FLAME10', description: '10% off, up to 50', percent: 10, maxDiscount: 50 },
    WELCOME25: { code: 'WELCOME25', description: '25 off orders of 150 or more', flat: 25, minSubtotal: 150 },
};

export interface PricingConfig {
    platformFee: number;
    taxPercent: number;
}

export interface PriceLine {
    price: number;
    quantity: number;
}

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

export function getPricingConfig(env: NodeJS.ProcessEnv = process.env): PricingConfig {
    const fee = Number(env.PLATFORM_FEE ?? 2);
    const tax = Number(env.TAX_PERCENT ?? 5);
    return {
        platformFee: Number.isFinite(fee) && fee >= 0 ? fee : 2,
        taxPercent: Number.isFinite(tax) && tax >= 0 ? tax : 5,
    };
}

export function evaluatePromo(code: string | undefined | null, subtotal: number): { discount: number; error: string | null; code: string | null } {
    if (!code || !code.trim()) return { discount: 0, error: null, code: null };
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

export function computeTotals(lines: PriceLine[], promoCode?: string | null, config: PricingConfig = getPricingConfig()): Totals {
    const subtotal = round2(lines.reduce((sum, l) => sum + l.price * l.quantity, 0));
    const promo = evaluatePromo(promoCode, subtotal);
    const platformFee = subtotal > 0 ? round2(config.platformFee) : 0;
    const taxable = Math.max(0, subtotal - promo.discount);
    const tax = round2((taxable * config.taxPercent) / 100);
    const total = round2(taxable + platformFee + tax);
    return { subtotal, discount: promo.discount, platformFee, tax, total, promoCode: promo.code, promoError: promo.error };
}
