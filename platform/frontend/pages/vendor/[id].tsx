// FlameFlick — vendor menu
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import AppShell from '../../components/AppShell';
import ItemCard from '../../components/ItemCard';
import { IconBack } from '../../components/Icons';
import { categories, MenuItem } from '../../lib/catalog';
import { formatMoney } from '../../lib/config';
import { useCatalog } from '../../hooks/useCatalog';
import { useCart } from '../../contexts/CartContext';

export default function VendorPage() {
    const router = useRouter();
    const id = typeof router.query.id === 'string' ? router.query.id : '';
    const { vendors, menu, loading } = useCatalog();
    const { add, count, totals } = useCart();
    const [category, setCategory] = useState('all');

    const vendor = vendors.find((v) => v.id === id);
    const items = useMemo(() => menu.filter((m) => m.vendorId === id), [menu, id]);
    const vendorCategories = useMemo(() => categories.filter((c) => c.id === 'all' || items.some((i) => i.category === c.id)), [items]);
    const shown = category === 'all' ? items : items.filter((i) => i.category === category);

    if (!router.isReady || loading) {
        return (
            <AppShell title="Menu">
                <div className="skeleton" style={{ height: 240, marginTop: 16 }} />
            </AppShell>
        );
    }

    if (!vendor) {
        return (
            <AppShell title="Vendor not found">
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🏪
                    </div>
                    <h2>We couldn&apos;t find that vendor</h2>
                    <p>It may have been renamed or closed. Pick another one from the menu.</p>
                    <Link className="btn btn--primary" href="/">
                        See all vendors
                    </Link>
                </div>
            </AppShell>
        );
    }

    const handleAdd = (item: MenuItem) => add(item, vendor.name);

    return (
        <AppShell title={vendor.name}>
            <div className="vendor-hero">
                <img src={vendor.image} alt="" />
                <div className="vendor-hero__scrim">
                    <h1>{vendor.name}</h1>
                    <div className="vendor-hero__meta">
                        <span className="rating">★ {vendor.rating.toFixed(1)}</span>
                        <span>{vendor.ratingCount} ratings</span>
                        <span>{vendor.location}</span>
                        <span>Ready in {vendor.prepTime}</span>
                    </div>
                </div>
                <button type="button" className="back-btn" onClick={() => router.back()} aria-label="Back">
                    <IconBack size={20} />
                </button>
            </div>

            {vendor.offer && (
                <div className="notice notice--demo" style={{ marginTop: 14 }}>
                    <span aria-hidden>🏷️</span>
                    <span>{vendor.offer}</span>
                </div>
            )}
            {!vendor.isOpen && (
                <div className="notice notice--error" style={{ marginTop: 14 }}>
                    {vendor.name} is closed right now. You can browse, but ordering is paused.
                </div>
            )}

            <div className="chips" role="group" aria-label="Filter menu">
                {vendorCategories.map((c) => (
                    <button key={c.id} type="button" className={`chip${category === c.id ? ' chip--active' : ''}`} aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                        <span aria-hidden>{c.emoji}</span>
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="section-head">
                <h2>Menu</h2>
                <span className="count">{shown.length} items</span>
            </div>

            <div className="item-grid">
                {shown.map((item) => (
                    <ItemCard key={item.id} item={vendor.isOpen ? item : { ...item, isAvailable: false }} onAdd={handleAdd} />
                ))}
            </div>

            {count > 0 && (
                <div style={{ marginTop: 22 }}>
                    <Link href="/cart" className="btn btn--primary btn--block" data-gesture-confirm>
                        View cart: {count} item{count > 1 ? 's' : ''}, {formatMoney(totals.total)}
                    </Link>
                </div>
            )}
        </AppShell>
    );
}
