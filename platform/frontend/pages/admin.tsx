// FlameFlick — admin dashboard: top sellers, settlements, users
import { useCallback, useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import StaffGate from '../components/StaffGate';
import VendorApprovals from '../components/VendorApprovals';
import { api } from '../lib/api';
import { formatMoney } from '../lib/config';

interface TopItem {
    id: string;
    name: string;
    totalSold: number;
    vendor?: { name: string };
}
interface Settlement {
    id: string;
    periodStart: string;
    periodEnd: string;
    totalSales: number;
    commission: number;
    payoutAmount: number;
    payoutStatus: string;
    vendor: { name: string };
}
interface UserRow {
    id: string;
    fullName: string;
    email: string;
    role: string;
}

const today = () => new Date().toISOString().slice(0, 10);

function Dashboard() {
    const [top, setTop] = useState<TopItem[]>([]);
    const [settlements, setSettlements] = useState<Settlement[]>([]);
    const [users, setUsers] = useState<UserRow[]>([]);
    const [range, setRange] = useState({ start: today(), end: today() });
    const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    const load = useCallback(async () => {
        try {
            const [t, s, u] = await Promise.all([api<TopItem[]>('/menu/top-selling?days=7'), api<Settlement[]>('/settlements'), api<UserRow[]>('/users')]);
            setTop(t);
            setSettlements(s);
            setUsers(u);
        } catch (e: any) {
            setMsg({ kind: 'error', text: e?.message ?? 'Could not load the dashboard' });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const run = async () => {
        setMsg(null);
        try {
            const res = await api<{ settlementsCreated: number; skippedExisting: number }>('/settlements/run', {
                method: 'POST',
                json: { periodStart: range.start, periodEnd: range.end },
            });
            setMsg({
                kind: 'success',
                text: `Settlement run finished: ${res.settlementsCreated} created, ${res.skippedExisting} already existed.`,
            });
            load();
        } catch (e: any) {
            setMsg({ kind: 'error', text: e?.message ?? 'Settlement run failed' });
        }
    };

    const max = Math.max(...top.map((t) => t.totalSold), 1);

    return (
        <>
            <h1 className="page-title">Admin dashboard</h1>
            <p className="page-lede">Approve new outlets, follow sales across every vendor and run payouts. Settlements also run automatically each night.</p>
            {msg && (
                <div className={`notice notice--${msg.kind}`} role="status" style={{ marginBottom: 14 }}>
                    {msg.text}
                </div>
            )}

            <VendorApprovals />

            <div className="panel" style={{ marginBottom: 18 }}>
                <h2 className="panel__title">Top sellers, last 7 days</h2>
                {top.length === 0 ? (
                    <p className="hint">No paid orders in the last week.</p>
                ) : (
                    <div className="bar-chart">
                        {top.map((t) => (
                            <div key={t.id} className="bar-chart__row">
                                <span className="bar-chart__label">{t.name}</span>
                                <span className="bar-chart__bar" style={{ width: `${(t.totalSold / max) * 100}%` }} />
                                <span style={{ textAlign: 'right' }}>{t.totalSold} sold</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="panel" style={{ marginBottom: 18 }}>
                <h2 className="panel__title">Settlements</h2>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="from">From</label>
                        <input id="from" type="date" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} data-gesture-ignore />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="to">To</label>
                        <input id="to" type="date" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} data-gesture-ignore />
                    </div>
                    <button type="button" className="btn btn--primary btn--sm" onClick={run}>
                        Run settlement
                    </button>
                </div>
                {settlements.length === 0 ? (
                    <p className="hint">No settlements yet.</p>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Vendor</th>
                                    <th>Period</th>
                                    <th>Sales</th>
                                    <th>Commission</th>
                                    <th>Payout</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {settlements.map((s) => (
                                    <tr key={s.id}>
                                        <td>{s.vendor.name}</td>
                                        <td>
                                            {s.periodStart.slice(0, 10)} to {s.periodEnd.slice(0, 10)}
                                        </td>
                                        <td>{formatMoney(s.totalSales)}</td>
                                        <td>{formatMoney(s.commission)}</td>
                                        <td>{formatMoney(s.payoutAmount)}</td>
                                        <td>{s.payoutStatus.toLowerCase()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="panel">
                <h2 className="panel__title">Accounts ({users.length})</h2>
                <div style={{ overflowX: 'auto' }}>
                    <table className="table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((u) => (
                                <tr key={u.id}>
                                    <td>{u.fullName}</td>
                                    <td>{u.email}</td>
                                    <td>{u.role.toLowerCase()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}

export default function AdminPage() {
    return (
        <AppShell title="Admin">
            <StaffGate roles={['ADMIN']}>
                <Dashboard />
            </StaffGate>
        </AppShell>
    );
}
