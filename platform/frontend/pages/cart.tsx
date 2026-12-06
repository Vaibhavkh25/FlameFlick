// FlameFlick — cart (multi-vendor), promo code and bill
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import AppShell from '../components/AppShell';
import BillSummary from '../components/BillSummary';
import CartGroup from '../components/CartGroup';
import { useCart } from '../contexts/CartContext';
import { groupByVendor } from '../lib/cart';
import { PROMO_CODES } from '../lib/pricing';

export default function CartPage() {
    const { lines, totals, promoCode, setQty, applyPromo, clearPromo, clear } = useCart();
    const [code, setCode] = useState('');
    const [promoMsg, setPromoMsg] = useState<string | null>(null);

    const submitPromo = (e: FormEvent) => {
        e.preventDefault();
        const err = applyPromo(code);
        setPromoMsg(err);
        if (!err) setCode('');
    };

    if (lines.length === 0) {
        return (
            <AppShell title="Cart" narrow>
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🛒
                    </div>
                    <h2>Your cart is empty</h2>
                    <p>Pick a vendor and add something you like. You can order from several vendors at once.</p>
                    <Link className="btn btn--primary" href="/" data-gesture-confirm>
                        Browse vendors
                    </Link>
                </div>
            </AppShell>
        );
    }

    const groups = groupByVendor(lines);

    return (
        <AppShell title="Cart">
            <h1 className="page-title">Your cart</h1>
            <p className="page-lede">
                {groups.length > 1 ? `${groups.length} vendors, one checkout. Each vendor gets its own part of the order.` : `Ordering from ${groups[0].vendorName}.`}
            </p>
            <div className="cart-layout">
                <div>
                    {groups.map((g) => (
                        <CartGroup key={g.vendorId} vendorName={g.vendorName} lines={g.lines} onSetQty={setQty} />
                    ))}
                    <button type="button" className="btn btn--ghost btn--sm" style={{ marginTop: 12 }} onClick={clear}>
                        Empty cart
                    </button>
                </div>
                <aside className="panel">
                    <h2 className="panel__title">Bill</h2>
                    {promoCode ? (
                        <div className="notice notice--success" style={{ marginBottom: 12 }}>
                            <span>
                                <strong>{promoCode}</strong> applied.
                            </span>
                            <button type="button" className="link" onClick={clearPromo} style={{ marginLeft: 'auto' }}>
                                Remove
                            </button>
                        </div>
                    ) : (
                        <form className="promo" onSubmit={submitPromo}>
                            <label className="visually-hidden" htmlFor="promo">
                                Promo code
                            </label>
                            <input id="promo" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Promo code" autoComplete="off" data-gesture-ignore />
                            <button type="submit" className="btn btn--ghost btn--sm" disabled={!code.trim()}>
                                Apply
                            </button>
                        </form>
                    )}
                    {promoMsg && (
                        <p className="hint" role="alert" style={{ color: 'var(--chili)', marginTop: 6 }}>
                            {promoMsg}
                        </p>
                    )}
                    {!promoCode && (
                        <p className="hint" style={{ margin: '6px 0 12px' }}>
                            Try {Object.entries(PROMO_CODES)
                                .map(([c, p]) => `${c} (${p.description})`)
                                .join(' or ')}
                            .
                        </p>
                    )}
                    <BillSummary totals={totals} />
                    <Link href="/checkout" className="btn btn--primary btn--block" style={{ marginTop: 16 }} data-gesture-confirm>
                        Go to checkout
                    </Link>
                </aside>
            </div>
        </AppShell>
    );
}
