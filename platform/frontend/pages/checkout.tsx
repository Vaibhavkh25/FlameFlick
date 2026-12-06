// FlameFlick — checkout.
// Live mode (API online + signed in): the API prices the cart, then the order is paid with
// simulated demo credits or Razorpay (only offered when the server has Razorpay keys).
// Offline demo mode: demo credits are spent from this browser's wallet; nothing leaves the kiosk.
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import BillSummary from '../components/BillSummary';
import PickupModal from '../components/PickupModal';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useWallet } from '../contexts/WalletContext';
import { api, ApiError } from '../lib/api';
import { formatMoney } from '../lib/config';
import { createDemoOrder } from '../lib/localOrders';

type Method = 'DEMO_WALLET' | 'RAZORPAY';

interface PaymentsConfig {
    currency: string;
    razorpay: { enabled: boolean; keyId: string | null; testMode: boolean };
}

interface Placed {
    orderId: string;
    pickupCode: string;
    total: number;
    simulated: boolean;
}

declare global {
    interface Window {
        Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (r: any) => void) => void };
    }
}

function loadRazorpayScript(): Promise<boolean> {
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.body.appendChild(s);
    });
}

export default function CheckoutPage() {
    const router = useRouter();
    const { liveMode, user, apiOnline } = useAuth();
    const { lines, totals, promoCode, clear } = useCart();
    const { balance, spendLocal, refresh } = useWallet();
    const [method, setMethod] = useState<Method>('DEMO_WALLET');
    const [payCfg, setPayCfg] = useState<PaymentsConfig | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [placed, setPlaced] = useState<Placed | null>(null);

    useEffect(() => {
        if (!liveMode) return setPayCfg(null);
        api<PaymentsConfig>('/payments/config')
            .then(setPayCfg)
            .catch(() => setPayCfg(null));
    }, [liveMode]);

    const razorpayEnabled = liveMode && !!payCfg?.razorpay.enabled;
    const shortBy = Math.max(0, totals.total - balance);

    const finish = (p: Placed) => {
        clear();
        setPlaced(p);
    };

    const payOffline = () => {
        if (!spendLocal(totals.total, `Order of ${lines.length} item${lines.length > 1 ? 's' : ''}`)) {
            setError(`Not enough demo credits. Add at least ${formatMoney(shortBy)} in your wallet.`);
            return;
        }
        const order = createDemoOrder(lines, totals);
        finish({ orderId: order.id, pickupCode: order.pickupCode, total: order.total, simulated: true });
    };

    const payLive = async () => {
        const created = await api<{ order: { id: string; pickupCode: string; totalAmount: number } }>('/orders', {
            method: 'POST',
            json: { items: lines.map((l) => ({ menuItemId: l.id, quantity: l.quantity })), promoCode: promoCode ?? undefined },
        });
        const order = created.order;

        if (method === 'DEMO_WALLET') {
            await api('/payments/demo-wallet', { method: 'POST', json: { orderId: order.id } });
            await refresh();
            finish({ orderId: order.id, pickupCode: order.pickupCode, total: Number(order.totalAmount), simulated: true });
            return;
        }

        const rzp = await api<{ keyId: string; razorpayOrderId: string; amount: number; currency: string }>('/payments/razorpay/order', {
            method: 'POST',
            json: { orderId: order.id },
        });
        if (!(await loadRazorpayScript()) || !window.Razorpay) {
            await api('/payments/failed', { method: 'POST', json: { orderId: order.id, reason: 'Checkout script failed to load' } }).catch(() => {});
            throw new Error('Could not load the Razorpay checkout. Check the network and try again.');
        }
        await new Promise<void>((resolve, reject) => {
            const checkout = new window.Razorpay!({
                key: rzp.keyId,
                amount: rzp.amount,
                currency: rzp.currency,
                order_id: rzp.razorpayOrderId,
                name: 'FlameFlick',
                description: `Order ${order.id.slice(0, 8)}`,
                prefill: { name: user?.fullName, email: user?.email },
                theme: { color: '#FF5D2A' },
                handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                    try {
                        await api('/payments/razorpay/verify', { method: 'POST', json: { orderId: order.id, ...resp } });
                        finish({ orderId: order.id, pickupCode: order.pickupCode, total: Number(order.totalAmount), simulated: false });
                        resolve();
                    } catch (e) {
                        reject(e);
                    }
                },
                modal: {
                    ondismiss: () => {
                        api('/payments/failed', { method: 'POST', json: { orderId: order.id, reason: 'Checkout closed' } }).catch(() => {});
                        reject(new Error('Payment cancelled. Your cart is still here.'));
                    },
                },
            });
            checkout.on('payment.failed', (r) => {
                api('/payments/failed', { method: 'POST', json: { orderId: order.id, reason: r?.error?.description ?? 'Payment failed' } }).catch(() => {});
                reject(new Error(r?.error?.description ?? 'Payment failed. No money was taken.'));
            });
            checkout.open();
        });
    };

    const placeOrder = async () => {
        setError(null);
        setBusy(true);
        try {
            if (liveMode) await payLive();
            else payOffline();
        } catch (e) {
            setError(e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong. Try again.');
        } finally {
            setBusy(false);
        }
    };

    if (placed) {
        return (
            <AppShell title="Order placed" narrow>
                <PickupModal {...placed} onClose={() => router.push('/orders')} />
            </AppShell>
        );
    }

    if (lines.length === 0) {
        return (
            <AppShell title="Checkout" narrow>
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🧾
                    </div>
                    <h2>Nothing to pay for yet</h2>
                    <p>Your cart is empty.</p>
                    <Link className="btn btn--primary" href="/" data-gesture-confirm>
                        Browse vendors
                    </Link>
                </div>
            </AppShell>
        );
    }

    const canPay = method === 'RAZORPAY' || liveMode || shortBy === 0;

    return (
        <AppShell title="Checkout" narrow>
            <h1 className="page-title">Checkout</h1>
            <p className="page-lede">Choose how to pay. You&apos;ll get a pickup code and QR straight after.</p>

            {!liveMode && (
                <div className="notice notice--demo" style={{ marginBottom: 16 }}>
                    <span>
                        Offline demo: this order stays on this kiosk and is paid with simulated credits.
                        {apiOnline && (
                            <>
                                {' '}
                                <Link className="link" href="/login?next=/checkout">
                                    Sign in
                                </Link>{' '}
                                to send it to the kitchen.
                            </>
                        )}
                    </span>
                </div>
            )}

            <div className="pay-options" role="radiogroup" aria-label="Payment method">
                <button type="button" role="radio" aria-checked={method === 'DEMO_WALLET'} className={`pay-option${method === 'DEMO_WALLET' ? ' pay-option--selected' : ''}`} onClick={() => setMethod('DEMO_WALLET')}>
                    <span className="pay-option__icon" aria-hidden>
                        🔥
                    </span>
                    <span>
                        <span className="pay-option__title">
                            FlameFlick Wallet <span className="tag tag--sim">Demo credits</span>
                        </span>
                        <span className="pay-option__sub">
                            Balance {formatMoney(balance)}. Simulated, no real money moves.
                        </span>
                    </span>
                </button>
                {razorpayEnabled && (
                    <button type="button" role="radio" aria-checked={method === 'RAZORPAY'} className={`pay-option${method === 'RAZORPAY' ? ' pay-option--selected' : ''}`} onClick={() => setMethod('RAZORPAY')}>
                        <span className="pay-option__icon" aria-hidden>
                            💳
                        </span>
                        <span>
                            <span className="pay-option__title">
                                Card, UPI or netbanking {payCfg?.razorpay.testMode && <span className="tag tag--sim">Test mode</span>}
                            </span>
                            <span className="pay-option__sub">Secure checkout by Razorpay.</span>
                        </span>
                    </button>
                )}
            </div>

            {method === 'DEMO_WALLET' && !liveMode && shortBy > 0 && (
                <div className="notice notice--error" style={{ marginTop: 14 }}>
                    <span>
                        You need {formatMoney(shortBy)} more in demo credits.{' '}
                        <Link className="link" href="/wallet">
                            Add credits
                        </Link>
                    </span>
                </div>
            )}

            <div className="panel" style={{ marginTop: 18 }}>
                <h2 className="panel__title">Order summary</h2>
                <ul className="order-card__items" style={{ listStyle: 'none', padding: 0 }}>
                    {lines.map((l) => (
                        <li key={l.id}>
                            {l.quantity} × {l.name} <span className="hint">({l.vendorName})</span>
                        </li>
                    ))}
                </ul>
                <BillSummary totals={totals} />
            </div>

            {error && (
                <div className="notice notice--error" role="alert" style={{ marginTop: 14 }}>
                    {error}
                </div>
            )}

            <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 18, minHeight: 54 }} onClick={placeOrder} disabled={busy || !canPay} data-gesture-confirm>
                {busy ? 'Placing order…' : `Pay ${formatMoney(totals.total)}`}
            </button>
        </AppShell>
    );
}
