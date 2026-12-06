// FlameFlick — item detail with quantity picker
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useState } from 'react';
import AppShell from '../../components/AppShell';
import { IconBack } from '../../components/Icons';
import { formatMoney } from '../../lib/config';
import { MAX_QTY_PER_ITEM } from '../../lib/pricing';
import { useCatalog } from '../../hooks/useCatalog';
import { useCart } from '../../contexts/CartContext';

export default function ItemPage() {
    const router = useRouter();
    const { menu, vendors, loading } = useCatalog();
    const { add } = useCart();
    const [qty, setQty] = useState(1);

    const item = menu.find((m) => m.id === router.query.id);
    const vendor = item ? vendors.find((v) => v.id === item.vendorId) : undefined;

    if (!router.isReady || loading) {
        return (
            <AppShell title="Item">
                <div className="skeleton" style={{ height: 320, marginTop: 16 }} />
            </AppShell>
        );
    }

    if (!item || !vendor) {
        return (
            <AppShell title="Item not found">
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🍽️
                    </div>
                    <h2>This dish isn&apos;t on the menu</h2>
                    <p>It may be sold out or removed today.</p>
                    <Link className="btn btn--primary" href="/">
                        Back to vendors
                    </Link>
                </div>
            </AppShell>
        );
    }

    const orderable = item.isAvailable && vendor.isOpen;

    const handleAdd = () => {
        add(item, vendor.name, qty);
        router.push(`/vendor/${vendor.id}`);
    };

    return (
        <AppShell title={item.name}>
            <div className="item-detail">
                <div className="item-detail__media">
                    <img src={item.image} alt={item.name} />
                    <button type="button" className="back-btn" onClick={() => router.back()} aria-label="Back">
                        <IconBack size={20} />
                    </button>
                    {item.isBestseller && <span className="bestseller">Bestseller</span>}
                </div>
                <div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <span className={`veg-badge veg-badge--inline ${item.isVeg ? 'veg' : 'nonveg'}`} title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}>
                            <span className="dot" />
                        </span>
                        <Link className="link" href={`/vendor/${vendor.id}`}>
                            {vendor.name}
                        </Link>
                    </div>
                    <h1 className="page-title" style={{ marginTop: 8 }}>
                        {item.name}
                    </h1>
                    <p className="page-lede">{item.description}</p>
                    <div className="price" style={{ fontSize: '1.5rem' }}>
                        {formatMoney(item.price)}
                    </div>

                    <div className="macros" aria-label="Approximate nutrition per serving">
                        {[
                            [item.calories, 'kcal'],
                            [`${item.proteinG}g`, 'protein'],
                            [`${item.carbsG}g`, 'carbs'],
                            [`${item.fatG}g`, 'fat'],
                        ].map(([v, u]) => (
                            <div key={u} className="macro">
                                <div className="macro__val">{v}</div>
                                <div className="macro__unit">{u}</div>
                            </div>
                        ))}
                    </div>
                    <p className="hint" style={{ marginBottom: 18 }}>
                        Nutrition values are approximate.
                    </p>

                    <div className="buy-row">
                        <div className="qty" role="group" aria-label="Quantity">
                            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="One less">
                                −
                            </button>
                            <span className="qty__val" aria-live="polite">
                                {qty}
                            </span>
                            <button type="button" onClick={() => setQty((q) => Math.min(MAX_QTY_PER_ITEM, q + 1))} disabled={qty >= MAX_QTY_PER_ITEM} aria-label="One more">
                                +
                            </button>
                        </div>
                        <button type="button" className="btn btn--primary" style={{ minHeight: 50 }} onClick={handleAdd} disabled={!orderable} data-gesture-confirm>
                            {orderable ? `Add ${qty} for ${formatMoney(item.price * qty)}` : 'Not available right now'}
                        </button>
                    </div>
                </div>
            </div>
        </AppShell>
    );
}
