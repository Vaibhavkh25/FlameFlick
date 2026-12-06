import { computeTotals, evaluatePromo } from '../lib/pricing';

const cfg = { platformFee: 2, taxPercent: 5 };

describe('pricing (mirrors the API)', () => {
    it('computes subtotal, fee, tax and total', () => {
        const t = computeTotals([{ price: 100, quantity: 2 }], null, cfg);
        expect(t).toMatchObject({ subtotal: 200, discount: 0, platformFee: 2, tax: 10, total: 212 });
    });

    it('caps FLAME10 at 50', () => {
        expect(evaluatePromo('flame10', 1000).discount).toBe(50);
        expect(evaluatePromo('FLAME10', 120).discount).toBe(12);
    });

    it('enforces the WELCOME25 minimum', () => {
        expect(evaluatePromo('WELCOME25', 100).error).toMatch(/at least 150/);
        expect(evaluatePromo('WELCOME25', 150).discount).toBe(25);
    });

    it('rejects unknown codes and charges nothing for an empty cart', () => {
        expect(evaluatePromo('FREEFOOD', 500).error).toMatch(/not valid/);
        expect(computeTotals([], null, cfg).total).toBe(0);
    });
});
