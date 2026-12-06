// FlameFlick — commission & promo allocation helpers (used by orders + settlements)

/** Commission amount for a vendor subtotal, rounded to 2 decimals. */
export function computeCommission(subtotal: number, commissionPercent: number): number {
    return Math.round(((subtotal * commissionPercent) / 100) * 100) / 100;
}

/**
 * Allocate a platform promo discount pro-rata across vendor subtotals.
 * Rounding remainder goes to the largest vendor so shares always sum exactly
 * to the discount (e.g. ₹50 across ₹200 / ₹300 → ₹20 / ₹30).
 */
export function allocatePromoDiscount(vendorSubtotals: Record<string, number>, discountAmount: number): Record<string, number> {
    const entries = Object.entries(vendorSubtotals);
    const total = entries.reduce((sum, [, v]) => sum + v, 0);
    if (total === 0) return {};

    const allocation: Record<string, number> = {};
    let allocated = 0;
    for (const [vendorId, subtotal] of entries) {
        const share = Math.round(((subtotal / total) * discountAmount) * 100) / 100;
        allocation[vendorId] = share;
        allocated += share;
    }
    const remainder = Math.round((discountAmount - allocated) * 100) / 100;
    if (remainder !== 0) {
        const [largest] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
        allocation[largest] = Math.round((allocation[largest] + remainder) * 100) / 100;
    }
    return allocation;
}
