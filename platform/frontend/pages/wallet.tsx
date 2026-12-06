// FlameFlick Wallet — SIMULATED demo credits. Nothing here is real money.
import { useState } from 'react';
import AppShell from '../components/AppShell';
import { MAX_TOP_UP, useWallet } from '../contexts/WalletContext';
import { formatMoney } from '../lib/config';

const PRESETS = [100, 250, 500];
const TX_LABEL = { TOP_UP: 'Credits added', PAYMENT: 'Order payment', REFUND: 'Refund', BONUS: 'Welcome credits' } as const;

export default function WalletPage() {
    const { balance, transactions, live, topUp } = useWallet();
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    const add = async (amount: number) => {
        setBusy(true);
        setMsg(null);
        try {
            await topUp(amount);
            setMsg({ kind: 'success', text: `Added ${amount} demo credits.` });
        } catch (e: any) {
            setMsg({ kind: 'error', text: e?.message ?? 'Could not add credits' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <AppShell title="Wallet" narrow>
            <div className="wallet-hero">
                <div className="wallet-hero__label">FlameFlick Wallet</div>
                <div className="wallet-hero__amount" data-testid="wallet-balance">
                    {formatMoney(balance)}
                </div>
                <div className="wallet-hero__note">
                    Demo credits for trying the kiosk. They are simulated and have no cash value. {live ? 'Synced with your account.' : 'Stored on this kiosk only.'}
                </div>
            </div>

            <div className="panel" style={{ marginTop: 18 }}>
                <h2 className="panel__title">Add demo credits</h2>
                <div className="topup">
                    {PRESETS.map((p) => (
                        <button key={p} type="button" className="btn btn--ghost" disabled={busy} onClick={() => add(p)}>
                            Add {p}
                        </button>
                    ))}
                </div>
                <p className="hint" style={{ marginTop: 8 }}>
                    Up to {MAX_TOP_UP} credits at a time.
                </p>
                {msg && (
                    <div className={`notice notice--${msg.kind}`} role="status" style={{ marginTop: 12 }}>
                        {msg.text}
                    </div>
                )}
            </div>

            <div className="section-head">
                <h2>History</h2>
                <span className="count">{transactions.length}</span>
            </div>
            {transactions.length === 0 ? (
                <p className="hint">No transactions yet.</p>
            ) : (
                <div className="panel">
                    {transactions.map((t) => (
                        <div key={t.id} className="tx">
                            <div>
                                <div>{t.note || TX_LABEL[t.type]}</div>
                                <div className="hint">{new Date(t.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                            </div>
                            <div className={`tx__amount${t.amount > 0 ? ' tx__amount--in' : ''}`}>
                                {t.amount > 0 ? '+' : '−'}
                                {formatMoney(Math.abs(t.amount))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </AppShell>
    );
}
