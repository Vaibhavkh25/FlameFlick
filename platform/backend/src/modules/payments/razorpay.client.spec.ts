import { createHmac } from 'crypto';
import { razorpayConfigured, verifyRazorpaySignature } from './razorpay.client';

describe('Razorpay signature verification', () => {
    const secret = 'unit_test_secret_value';
    const sign = (o: string, p: string) => createHmac('sha256', secret).update(`${o}|${p}`).digest('hex');

    it('accepts a valid signature', () => {
        expect(verifyRazorpaySignature('order_A', 'pay_B', sign('order_A', 'pay_B'), secret)).toBe(true);
    });
    it('rejects a tampered payment id or wrong secret', () => {
        expect(verifyRazorpaySignature('order_A', 'pay_X', sign('order_A', 'pay_B'), secret)).toBe(false);
        expect(verifyRazorpaySignature('order_A', 'pay_B', sign('order_A', 'pay_B'), 'other')).toBe(false);
    });
    it('rejects empty or malformed input', () => {
        expect(verifyRazorpaySignature('', 'p', 'sig', secret)).toBe(false);
        expect(verifyRazorpaySignature('o', 'p', 'short', secret)).toBe(false);
    });
    it('is only enabled when both keys are present', () => {
        expect(razorpayConfigured({} as any)).toBe(false);
        expect(razorpayConfigured({ RAZORPAY_KEY_ID: 'rzp_test_x' } as any)).toBe(false);
        expect(razorpayConfigured({ RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'y' } as any)).toBe(true);
    });
});
