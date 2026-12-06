import { computeTotals, evaluatePromo, getPricingConfig } from './pricing';

const cfg = { platformFee: 2, taxPercent: 5 };

describe('computeTotals', () => {
    it('computes subtotal, fee, tax and total', () => {
        const t = computeTotals([{ price: 80, quantity: 2 }, { price: 60, quantity: 1 }], null, cfg);
        expect(t).toMatchObject({ subtotal: 220, discount: 0, platformFee: 2, tax: 11, total: 233 });
    });
    it('charges no fee on an empty cart', () => {
        expect(computeTotals([], null, cfg)).toMatchObject({ subtotal: 0, platformFee: 0, tax: 0, total: 0 });
    });
    it('applies FLAME10 capped at 50 before tax', () => {
        const t = computeTotals([{ price: 1000, quantity: 1 }], 'flame10', cfg);
        expect(t.discount).toBe(50);
        expect(t.tax).toBe(47.5);
        expect(t.total).toBe(999.5);
        expect(t.promoCode).toBe('FLAME10');
    });
    it('reports an invalid code without discounting', () => {
        const t = computeTotals([{ price: 100, quantity: 1 }], 'NOPE', cfg);
        expect(t.discount).toBe(0);
        expect(t.promoError).toMatch(/not valid/);
    });
});

describe('evaluatePromo', () => {
    it('enforces minimum subtotal', () => {
        expect(evaluatePromo('WELCOME25', 100).error).toMatch(/at least 150/);
        expect(evaluatePromo('WELCOME25', 150).discount).toBe(25);
    });
    it('never discounts more than the subtotal', () => {
        expect(evaluatePromo('FLAME10', 10).discount).toBe(1);
    });
});

describe('getPricingConfig', () => {
    it('reads env and falls back on invalid values', () => {
        expect(getPricingConfig({ PLATFORM_FEE: '5', TAX_PERCENT: '0' } as any)).toEqual({ platformFee: 5, taxPercent: 0 });
        expect(getPricingConfig({ PLATFORM_FEE: 'abc', TAX_PERCENT: '-3' } as any)).toEqual({ platformFee: 2, taxPercent: 5 });
    });
});
