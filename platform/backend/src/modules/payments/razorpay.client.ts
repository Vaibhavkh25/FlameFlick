// FlameFlick — minimal Razorpay REST client (server-side only; secrets never reach the browser).
// Docs: https://razorpay.com/docs/api/orders/ and https://razorpay.com/docs/payments/server-integration/
import { createHmac, timingSafeEqual } from 'crypto';

export function razorpayConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
    return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

export function razorpayKeyId(): string | null {
    return process.env.RAZORPAY_KEY_ID || null;
}

export interface RazorpayOrder {
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
}

export async function createRazorpayOrder(amountMinor: number, currency: string, receipt: string): Promise<RazorpayOrder> {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amountMinor, currency, receipt }),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error?.description || `Razorpay responded with HTTP ${res.status}`);
    return body as RazorpayOrder;
}

/** Verify `razorpay_signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)` in constant time. */
export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string, secret: string): boolean {
    if (!orderId || !paymentId || !signature || !secret) return false;
    const expected = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
}
