// FlameFlick — home: hero, gesture legend, search, categories and vendors
import Link from 'next/link';
import { useMemo, useState } from 'react';
import AppShell from '../components/AppShell';
import VendorCard from '../components/VendorCard';
import { IconSearch } from '../components/Icons';
import { categories } from '../lib/catalog';
import { GESTURES, POINTER_GUIDE } from '../lib/gestures';
import { useGestures } from '../contexts/GestureContext';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../contexts/AuthContext';

export default function HomePage() {
    const { vendors, menu, source, loading } = useCatalog();
    const { apiOnline, user, ready } = useAuth();
    const gestures = useGestures();
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('all');

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return vendors.filter((v) => {
            const items = menu.filter((m) => m.vendorId === v.id);
            const inCategory = category === 'all' || items.some((m) => m.category === category);
            const matches =
                !q ||
                v.name.toLowerCase().includes(q) ||
                v.cuisine.some((c) => c.toLowerCase().includes(q)) ||
                v.location.toLowerCase().includes(q) ||
                items.some((m) => m.name.toLowerCase().includes(q));
            return inCategory && matches;
        });
    }, [vendors, menu, query, category]);

    const openCount = filtered.filter((v) => v.isOpen).length;

    return (
        <AppShell>
            <section className="hero">
                <div>
                    <h1 className="hero__title">Order lunch without touching a thing.</h1>
                    <p className="hero__lede" style={{ marginTop: 14 }}>
                        Raise a hand to the kiosk camera to browse, add and pay, or tap the screen as usual. Pick up from the counter with your code.
                    </p>
                    <div className="hero__actions" style={{ marginTop: 18 }}>
                        <a className="btn btn--primary" href="#vendors">
                            Start an order
                        </a>
                        <button type="button" className="btn btn--smoke" onClick={gestures.toggle}>
                            {gestures.enabled ? 'Turn gestures off' : 'Turn gestures on'}
                        </button>
                    </div>
                </div>
                <div className="legend" aria-label="Gesture controls">
                    {gestures.style === 'pointer'
                        ? POINTER_GUIDE.map((g) => (
                              <div key={g.title} className="legend__item">
                                  <span className="legend__glyph" aria-hidden>
                                      {g.emoji}
                                  </span>
                                  <span className="legend__title">{g.title}</span>
                                  <span className="legend__hint">{g.hint}</span>
                              </div>
                          ))
                        : GESTURES.map((g) => (
                        <div key={g.action} className="legend__item">
                            <span className="legend__glyph" aria-hidden>
                                {g.emoji}
                            </span>
                            <span className="legend__title">{g.title}</span>
                            <span className="legend__hint">{g.fingers === 0 ? 'Make a fist' : `Show ${g.fingers} finger${g.fingers > 1 ? 's' : ''}`}</span>
                        </div>
                    ))}
                </div>
            </section>

            {ready && !loading && source === 'sample' && (
                <div className="notice notice--demo" style={{ marginTop: 20 }}>
                    <span aria-hidden>🔥</span>
                    <span>
                        {apiOnline
                            ? 'Showing the sample menu.'
                            : 'Demo mode: the ordering server is not connected, so this kiosk uses a sample menu and simulated demo credits. Orders stay on this device.'}
                    </span>
                </div>
            )}
            {ready && apiOnline && !user && (
                <div className="notice notice--info" style={{ marginTop: 12 }}>
                    <span aria-hidden>👋</span>
                    <span>
                        <Link className="link" href="/login">
                            Sign in
                        </Link>{' '}
                        to send orders to the kitchen. Without an account, orders are simulated on this device.
                    </span>
                </div>
            )}

            <div id="vendors" className="search" style={{ marginTop: 26 }}>
                <IconSearch size={20} />
                <label htmlFor="search" className="visually-hidden">
                    Search vendors and dishes
                </label>
                <input id="search" type="search" placeholder="Search vendors or dishes" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
            </div>

            <div className="chips" role="group" aria-label="Filter by category">
                {categories.map((c) => (
                    <button key={c.id} type="button" className={`chip${category === c.id ? ' chip--active' : ''}`} aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                        <span aria-hidden>{c.emoji}</span>
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="section-head">
                <h2>{category === 'all' ? 'Food vendors' : categories.find((c) => c.id === category)?.label}</h2>
                <span className="count">{openCount} open now</span>
            </div>

            {loading ? (
                <div className="vendor-grid">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="skeleton" style={{ height: 280 }} />
                    ))}
                </div>
            ) : filtered.length ? (
                <div className="vendor-grid">
                    {filtered.map((v) => (
                        <VendorCard key={v.id} vendor={v} />
                    ))}
                </div>
            ) : (
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🔍
                    </div>
                    <h2>No vendors match</h2>
                    <p>Try another dish name or pick a different category.</p>
                    <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => {
                            setQuery('');
                            setCategory('all');
                        }}
                    >
                        Clear filters
                    </button>
                </div>
            )}
        </AppShell>
    );
}
