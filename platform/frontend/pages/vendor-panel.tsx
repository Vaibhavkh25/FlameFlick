// FlameFlick — vendor panel: incoming orders and pickup, menu management, outlet settings
import { FormEvent, useCallback, useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import MenuItemForm, { StaffMenuItem } from '../components/MenuItemForm';
import StaffGate from '../components/StaffGate';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { formatMoney } from '../lib/config';

interface VendorOrder {
    id: string;
    orderStatus: 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
    createdAt: string;
    items: { quantity: number; itemPrice: number; menuItem: { name: string } }[];
}

interface StaffVendor {
    id: string;
    name: string;
    outletCode: string;
    location: string | null;
    cuisine: string[];
    prepTime: string | null;
    offer: string | null;
    imageUrl: string | null;
    isOpen: boolean;
    status: 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    menuItems: StaffMenuItem[];
}

type Tab = 'orders' | 'menu' | 'outlet';
type Msg = { kind: 'success' | 'error'; text: string } | null;

const NEXT: Partial<Record<VendorOrder['orderStatus'], VendorOrder['orderStatus']>> = { CONFIRMED: 'PREPARING', PREPARING: 'READY' };
const NEXT_LABEL: Record<string, string> = { PREPARING: 'Start preparing', READY: 'Mark ready' };

const STATUS_NOTE: Record<StaffVendor['status'], string | null> = {
    PENDING: 'Your outlet is waiting for an admin to approve it. Customers can’t see it yet, but you can set up your menu now.',
    ACTIVE: null,
    INACTIVE: 'An admin has deactivated this outlet. Customers can’t see it or order from it.',
    SUSPENDED: 'An admin has suspended this outlet. Customers can’t see it or order from it.',
};

function Orders({ vendor }: { vendor: StaffVendor }) {
    const [orders, setOrders] = useState<VendorOrder[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [scan, setScan] = useState({ orderId: '', code: '' });
    const [scanMsg, setScanMsg] = useState<Msg>(null);

    const load = useCallback(async () => {
        try {
            setOrders(await api<VendorOrder[]>(`/vendors/${vendor.id}/orders`));
            setError(null);
        } catch (e: any) {
            setError(e?.message ?? 'Could not load orders');
        }
    }, [vendor.id]);

    useEffect(() => {
        load();
        const id = setInterval(load, 8000);
        return () => clearInterval(id);
    }, [load]);

    const advance = async (o: VendorOrder) => {
        const status = NEXT[o.orderStatus];
        if (!status) return;
        try {
            await api(`/vendors/orders/${o.id}/status`, { method: 'PATCH', json: { status } });
            load();
        } catch (e: any) {
            setError(e?.message ?? 'Could not update the order');
        }
    };

    const verify = async (e: FormEvent) => {
        e.preventDefault();
        setScanMsg(null);
        // Accept the raw QR content ("<orderId>|<code>") pasted from a scanner, or the two fields.
        let { orderId, code } = scan;
        if (orderId.includes('|')) [orderId, code] = orderId.split('|');
        try {
            const res = await api<{ message: string }>('/pickup/scan', { method: 'POST', json: { orderId: orderId.trim(), pickupCode: code.trim() } });
            setScanMsg({ kind: 'success', text: res.message });
            setScan({ orderId: '', code: '' });
            load();
        } catch (err: any) {
            setScanMsg({ kind: 'error', text: err?.message ?? 'Pickup check failed' });
        }
    };

    const active = orders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.orderStatus));
    const done = orders.filter((o) => o.orderStatus === 'COMPLETED').length;

    return (
        <>
            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>
                    {error}
                </div>
            )}
            <form className="panel" onSubmit={verify} style={{ marginBottom: 18 }}>
                <h2 className="panel__title">Hand over an order</h2>
                <div className="form-grid">
                    <div className="field">
                        <label htmlFor="scan-order">Order ID or scanned QR</label>
                        <input id="scan-order" value={scan.orderId} onChange={(e) => setScan({ ...scan, orderId: e.target.value })} required data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="scan-code">Pickup code</label>
                        <input id="scan-code" inputMode="numeric" value={scan.code} onChange={(e) => setScan({ ...scan, code: e.target.value })} placeholder="6 digits" data-gesture-ignore />
                    </div>
                </div>
                <button type="submit" className="btn btn--primary">
                    Confirm pickup
                </button>
                {scanMsg && (
                    <div className={`notice notice--${scanMsg.kind}`} role="status" style={{ marginTop: 12 }}>
                        {scanMsg.text}
                    </div>
                )}
            </form>

            <div className="section-head">
                <h2>Active orders</h2>
                <span className="count">
                    {active.length} active, {done} collected
                </span>
            </div>
            {active.length === 0 && <p className="hint">No active orders right now. New paid orders appear here within a few seconds.</p>}
            {active.map((o) => (
                <article key={o.id} className="order-card">
                    <div className="order-card__head">
                        <div>
                            <strong>Order {o.id.slice(0, 8).toUpperCase()}</strong>
                            <div className="hint">{new Date(o.createdAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}</div>
                        </div>
                        <span className={`status status--${o.orderStatus}`}>{o.orderStatus.toLowerCase()}</span>
                    </div>
                    <div className="order-card__items">{o.items.map((i) => `${i.quantity} × ${i.menuItem.name}`).join(', ')}</div>
                    <div className="order-card__foot">
                        <span>{formatMoney(o.items.reduce((s, i) => s + i.quantity * Number(i.itemPrice), 0))} from this outlet</span>
                        {NEXT[o.orderStatus] && (
                            <button type="button" className="btn btn--primary btn--sm" onClick={() => advance(o)}>
                                {NEXT_LABEL[NEXT[o.orderStatus]!]}
                            </button>
                        )}
                    </div>
                </article>
            ))}
        </>
    );
}

function Menu({ vendor, reload }: { vendor: StaffVendor; reload: () => void }) {
    const [editing, setEditing] = useState<StaffMenuItem | 'new' | null>(null);
    const [error, setError] = useState<string | null>(null);

    const toggle = async (item: StaffMenuItem) => {
        try {
            await api(`/menu/${item.id}`, { method: 'PATCH', json: { isAvailable: !item.isAvailable } });
            reload();
        } catch (e: any) {
            setError(e?.message ?? 'Could not update the item');
        }
    };

    return (
        <>
            <div className="toolbar">
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setEditing('new')}>
                    Add item
                </button>
                <span className="hint">
                    {vendor.menuItems.length} items, {vendor.menuItems.filter((i) => i.isAvailable).length} {vendor.status === 'ACTIVE' ? 'shown to customers' : 'will show once the outlet is approved'}
                </span>
            </div>
            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>
                    {error}
                </div>
            )}
            {vendor.menuItems.length === 0 ? (
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🍳
                    </div>
                    <h2>No menu items yet</h2>
                    <p>Add your first dish. Hidden items stay in your list but customers can&apos;t order them.</p>
                </div>
            ) : (
                <div className="panel">
                    {vendor.menuItems.map((item) => (
                        <div key={item.id} className={`menu-row${item.isAvailable ? '' : ' menu-row--hidden'}`}>
                            {item.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img className="menu-row__thumb" src={item.imageUrl} alt="" />
                            ) : (
                                <span className="menu-row__thumb" aria-hidden>
                                    🍽️
                                </span>
                            )}
                            <div>
                                <div className="menu-row__name">
                                    <span className={`veg-badge veg-badge--inline ${item.isVeg ? 'veg' : 'nonveg'}`} aria-label={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}>
                                        <span className="dot" />
                                    </span>
                                    {item.name}
                                </div>
                                <div className="menu-row__meta">
                                    {formatMoney(item.price)}, {item.category.replace('-', ' ')}
                                    {item.isBestseller ? ', bestseller' : ''}
                                    {item.isAvailable ? '' : ', hidden'}
                                </div>
                            </div>
                            <div className="menu-row__actions">
                                <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggle(item)}>
                                    {item.isAvailable ? 'Hide' : 'Show'}
                                </button>
                                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(item)}>
                                    Edit
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {editing && (
                <MenuItemForm
                    vendorId={vendor.id}
                    item={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        reload();
                    }}
                />
            )}
        </>
    );
}

function Outlet({ vendor, reload }: { vendor: StaffVendor; reload: () => void }) {
    const [form, setForm] = useState({
        name: vendor.name,
        location: vendor.location ?? '',
        cuisine: vendor.cuisine.join(', '),
        prepTime: vendor.prepTime ?? '',
        offer: vendor.offer ?? '',
        imageUrl: vendor.imageUrl ?? '',
    });
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<Msg>(null);
    const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const save = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
            await api(`/vendors/${vendor.id}`, {
                method: 'PATCH',
                json: {
                    name: form.name.trim(),
                    location: form.location.trim(),
                    cuisine: form.cuisine
                        .split(',')
                        .map((c) => c.trim())
                        .filter(Boolean)
                        .slice(0, 6),
                    prepTime: form.prepTime.trim(),
                    offer: form.offer.trim(),
                    ...(form.imageUrl.trim() ? { imageUrl: form.imageUrl.trim() } : {}),
                },
            });
            setMsg({ kind: 'success', text: 'Outlet details saved.' });
            reload();
        } catch (err: any) {
            setMsg({ kind: 'error', text: err?.message ?? 'Could not save the outlet' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <form className="panel" onSubmit={save}>
            <h2 className="panel__title">Outlet details</h2>
            <div className="form-grid">
                <div className="field">
                    <label htmlFor="o-name">Outlet name</label>
                    <input id="o-name" value={form.name} onChange={set('name')} required minLength={2} maxLength={80} data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="o-code">Outlet code</label>
                    <input id="o-code" value={vendor.outletCode} readOnly data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="o-loc">Location</label>
                    <input id="o-loc" value={form.location} onChange={set('location')} maxLength={120} data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="o-cuisine">Cuisines</label>
                    <input id="o-cuisine" value={form.cuisine} onChange={set('cuisine')} data-gesture-ignore />
                    <span className="field__hint">Separate with commas, up to 6</span>
                </div>
                <div className="field">
                    <label htmlFor="o-prep">Typical prep time</label>
                    <input id="o-prep" value={form.prepTime} onChange={set('prepTime')} placeholder="10-15 min" maxLength={30} data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="o-offer">Offer line (optional)</label>
                    <input id="o-offer" value={form.offer} onChange={set('offer')} placeholder="10% off above ₹200" maxLength={60} data-gesture-ignore />
                </div>
                <div className="field field--wide">
                    <label htmlFor="o-img">Cover image URL (optional)</label>
                    <input id="o-img" type="url" value={form.imageUrl} onChange={set('imageUrl')} placeholder="https://…" data-gesture-ignore />
                </div>
            </div>
            {msg && (
                <div className={`notice notice--${msg.kind}`} role="status" style={{ marginBottom: 12 }}>
                    {msg.text}
                </div>
            )}
            <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save outlet'}
            </button>
        </form>
    );
}

function Panel() {
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN';
    const [outlets, setOutlets] = useState<{ id: string; name: string; status: string }[]>([]);
    const [vendorId, setVendorId] = useState<string>('');
    const [vendor, setVendor] = useState<StaffVendor | null>(null);
    const [tab, setTab] = useState<Tab>('orders');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isAdmin) return;
        api<{ id: string; name: string; status: string }[]>('/vendors/admin/all')
            .then((list) => {
                setOutlets(list);
                setVendorId((current) => current || list[0]?.id || '');
            })
            .catch((e) => setError(e?.message ?? 'Could not load outlets'));
    }, [isAdmin]);

    const load = useCallback(async () => {
        try {
            if (isAdmin) {
                if (vendorId) setVendor(await api<StaffVendor>(`/vendors/admin/${vendorId}`));
            } else {
                setVendor(await api<StaffVendor>('/vendors/mine'));
            }
            setError(null);
        } catch (e: any) {
            setError(e?.message ?? 'Could not load your outlet');
        }
    }, [isAdmin, vendorId]);

    useEffect(() => {
        load();
    }, [load]);

    const toggleOpen = async () => {
        if (!vendor) return;
        try {
            await api(`/vendors/${vendor.id}`, { method: 'PATCH', json: { isOpen: !vendor.isOpen } });
            load();
        } catch (e: any) {
            setError(e?.message ?? 'Could not update the outlet');
        }
    };

    const note = vendor ? STATUS_NOTE[vendor.status] : null;

    return (
        <>
            <h1 className="page-title">{vendor?.name ?? 'Vendor panel'}</h1>
            <p className="page-lede">
                {vendor ? (
                    <>
                        <span className={`status status--${vendor.status}`}>{vendor.status === 'ACTIVE' ? 'approved' : vendor.status.toLowerCase()}</span>{' '}
                        {vendor.status === 'ACTIVE' ? (vendor.isOpen ? 'Taking orders now.' : 'Paused, customers can browse but not order.') : null}
                    </>
                ) : (
                    'Loading your outlet…'
                )}
            </p>

            <div className="toolbar">
                {isAdmin && (
                    <select className="btn btn--ghost btn--sm" value={vendorId} onChange={(e) => setVendorId(e.target.value)} aria-label="Outlet" data-gesture-ignore>
                        {outlets.map((v) => (
                            <option key={v.id} value={v.id}>
                                {v.name}
                                {v.status === 'ACTIVE' ? '' : ` (${v.status.toLowerCase()})`}
                            </option>
                        ))}
                    </select>
                )}
                {vendor?.status === 'ACTIVE' && (
                    <button type="button" className={`btn btn--sm ${vendor.isOpen ? 'btn--ghost' : 'btn--primary'}`} onClick={toggleOpen}>
                        {vendor.isOpen ? 'Pause ordering' : 'Open for orders'}
                    </button>
                )}
            </div>

            {note && (
                <div className="notice notice--demo" style={{ marginBottom: 16 }}>
                    {note}
                </div>
            )}
            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>
                    {error}
                </div>
            )}

            {vendor && (
                <>
                    <div className="tabs" role="tablist" aria-label="Vendor panel sections">
                        {(
                            [
                                ['orders', 'Orders'],
                                ['menu', `Menu (${vendor.menuItems.length})`],
                                ['outlet', 'Outlet'],
                            ] as const
                        ).map(([value, label]) => (
                            <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>
                                {label}
                            </button>
                        ))}
                    </div>
                    {tab === 'orders' && <Orders vendor={vendor} />}
                    {tab === 'menu' && <Menu vendor={vendor} reload={load} />}
                    {tab === 'outlet' && <Outlet key={vendor.id} vendor={vendor} reload={load} />}
                </>
            )}
        </>
    );
}

export default function VendorPanelPage() {
    return (
        <AppShell title="Vendor panel">
            <StaffGate roles={['VENDOR', 'ADMIN']}>
                <Panel />
            </StaffGate>
        </AppShell>
    );
}
