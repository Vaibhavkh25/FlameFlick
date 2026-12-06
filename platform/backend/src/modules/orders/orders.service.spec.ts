// FlameFlick — order maths: commission, promo allocation, cart normalisation, pickup codes
import { BadRequestException } from '@nestjs/common';
import { allocatePromoDiscount, computeCommission } from '../../utils/commission';
import { generatePickupCode, normalizeCart } from './orders.service';

describe('computeCommission', () => {
    it.each([
        [500, 10, 50],
        [1000, 8, 80],
        [250, 12, 30],
        [1000, 0, 0],
        [0, 10, 0],
        [333, 10, 33.3],
    ])('%d at %d%% → %d', (subtotal, pct, expected) => {
        expect(computeCommission(subtotal, pct)).toBe(expected);
    });
});

describe('allocatePromoDiscount', () => {
    it('splits pro-rata across vendors', () => {
        expect(allocatePromoDiscount({ a: 200, b: 300 }, 50)).toEqual({ a: 20, b: 30 });
    });
    it('gives a single vendor the whole discount', () => {
        expect(allocatePromoDiscount({ v1: 500 }, 100)).toEqual({ v1: 100 });
    });
    it('always sums exactly to the discount (rounding remainder)', () => {
        const alloc = allocatePromoDiscount({ a: 100, b: 100, c: 100 }, 10);
        const sum = Object.values(alloc).reduce((s, v) => s + v, 0);
        expect(Math.round(sum * 100) / 100).toBe(10);
    });
    it('returns {} when there is nothing to allocate against', () => {
        expect(allocatePromoDiscount({}, 50)).toEqual({});
    });
});

describe('normalizeCart', () => {
    it('merges duplicate lines', () => {
        expect(normalizeCart([{ menuItemId: 'x', quantity: 2 }, { menuItemId: 'y', quantity: 1 }, { menuItemId: 'x', quantity: 3 }])).toEqual([
            { menuItemId: 'x', quantity: 5 },
            { menuItemId: 'y', quantity: 1 },
        ]);
    });
    it('rejects more than 20 of one item after merging', () => {
        expect(() => normalizeCart([{ menuItemId: 'x', quantity: 15 }, { menuItemId: 'x', quantity: 6 }])).toThrow(BadRequestException);
    });
});

describe('generatePickupCode', () => {
    it('is always 6 digits', () => {
        for (let i = 0; i < 500; i++) expect(generatePickupCode()).toMatch(/^\d{6}$/);
    });
});
