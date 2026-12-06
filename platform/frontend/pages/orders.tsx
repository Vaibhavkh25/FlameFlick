// FlameFlick — order history and live status
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import PickupModal from '../components/PickupModal';
import { useAuth } from '../contexts/AuthContext';
import { useWallet } from '../contexts/WalletContext';
import { api } from '../lib/api';
import { formatMoney } from '../lib/config';
import { KioskOrder, OrderStatus, orderFromApi, readDemoOrders } from '../lib/localOrders';

const STEPS: OrderStatus[] = ['CONFIRMED', 'PREPARING', 'READY', 'COMPLETED'];
const LABEL: Record<OrderStatus, string> = {
    PLACED: 'Awaiting payment',
    CONFIRMED: 'Confirmed',
    PREPARING: 'Preparing',
    READY: 'Ready for pickup',
    COMPLETED: 'Picked up',
    CANCELLED: 'Cancelled',
};

export default function OrdersPage() {
    const { liveMode } = useAuth();
    const { refresh: refreshWallet } = useWallet();
    const [orders, setOrders] = useState<KioskOrder[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [showCode, setShowCode] = useState<KioskOrder | null>(null);

    const load = useCallback(async () => {
        if (!liveMode) {
            setOrders(readDemoOrders());
            return;
        }
        try {
            const data = await api<any[]>('/orders/mine');
            setOrders(data.map(orderFromApi));
            setError(null);
        } catch (e: any) {
            setError(e?.message ?? 'Could not load orders');
            setOrders((prev) => prev ?? []);
        }
    }, [liveMode]);

    useEffect(() => {
        load();
        const id = setInterval(load, liveMode ? 10000 : 30000);
        return () => clearInterval(id);
    }, [load, liveMode]);

    const cancel = async (o: KioskOrder) => {
        try {
            await api(`/orders/${o.id}/cancel`, { method: 'POST' });
            await Promise.all([load(), refreshWallet()]);
        } catch (e: any) {
            setError(e?.message ?? 'Could not cancel the order');
        }
    };

    return (
        <AppShell title="Orders" narrow>
            <h1 className="page-title">Your orders</h1>
            <p className="page-lede">{liveMode ? 'Status updates every few seconds while this screen is open.' : 'Demo orders placed on this kiosk. They move through the kitchen on a timer.'}</p>

            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>
                    {error}
                </div>
            )}

            {orders === null && <div className="skeleton" style={{ height: 140 }} />}

            {orders && orders.length === 0 && (
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🧾
                    </div>
                    <h2>No orders yet</h2>
                    <p>When you place an order, its pickup code and status show up here.</p>
                    <Link className="btn btn--primary" href="/" data-gesture-confirm>
                        Start an order
                    </Link>
                </div>
            )}

            {orders?.map((o) => {
                const stepIdx = STEPS.indexOf(o.orderStatus);
                const active = !['COMPLETED', 'CANCELLED'].includes(o.orderStatus);
                return (
                    <article key={o.id} className="order-card">
                        <div className="order-card__head">
                            <div>
                                <strong>Order {o.id.slice(0, 8).toUpperCase()}</strong>
                                <div className="hint">{new Date(o.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                            </div>
                            <span className={`status status--${o.orderStatus}`}>{LABEL[o.orderStatus]}</span>
                        </div>
                        <div className="order-card__items">{o.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</div>
                        {o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'PLACED' && (
                            <>
                                <div className="track" aria-hidden>
                                    {STEPS.map((s, i) => (
                                        <span key={s} className={`track__step${i <= stepIdx ? ' track__step--done' : ''}`} />
                                    ))}
                                </div>
                                <div className="track__labels" aria-hidden>
                                    {STEPS.map((s) => (
                                        <span key={s}>{LABEL[s]}</span>
                                    ))}
                                </div>
                            </>
                        )}
                        <div className="order-card__foot">
                            <span>
                                {formatMoney(o.total)}
                                {o.paymentMethod === 'DEMO_WALLET' && <span className="tag tag--sim" style={{ marginLeft: 8 }}>Demo credits</span>}
                                {o.paymentStatus === 'REFUNDED' && <span className="tag" style={{ marginLeft: 8 }}>Refunded</span>}
                            </span>
                            <span style={{ display: 'flex', gap: 8 }}>
                                {active && o.paymentStatus === 'PAID' && (
                                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowCode(o)}>
                                        Show pickup code
                                    </button>
                                )}
                                {liveMode && o.source === 'api' && ['PLACED', 'CONFIRMED'].includes(o.orderStatus) && !(o.paymentMethod === 'RAZORPAY' && o.paymentStatus === 'PAID') && (
                                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => cancel(o)}>
                                        Cancel order
                                    </button>
                                )}
                            </span>
                        </div>
                    </article>
                );
            })}

            {showCode && <PickupModal orderId={showCode.id} pickupCode={showCode.pickupCode} total={showCode.total} simulated={showCode.paymentMethod === 'DEMO_WALLET'} onClose={() => setShowCode(null)} />}
        </AppShell>
    );
}
