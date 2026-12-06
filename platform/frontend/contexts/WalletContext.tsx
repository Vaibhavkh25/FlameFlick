// FlameFlick Wallet — SIMULATED demo credits.
// Live mode: balance + history come from the API. Offline demo: kept in this browser.
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { KEYS, readJSON, writeJSON } from '../lib/storage';
import { useAuth } from './AuthContext';

export interface WalletTx {
    id: string;
    type: 'TOP_UP' | 'PAYMENT' | 'REFUND' | 'BONUS';
    amount: number;
    balance: number;
    note: string | null;
    createdAt: string;
}

interface WalletCtx {
    balance: number;
    transactions: WalletTx[];
    live: boolean;
    topUp: (amount: number) => Promise<void>;
    /** Offline demo only — live payments are debited by the API. */
    spendLocal: (amount: number, note: string) => boolean;
    refresh: () => Promise<void>;
}

export const DEMO_START_CREDITS = 500;
export const MAX_TOP_UP = 1000;
export const MAX_BALANCE = 5000;

const WalletContext = createContext<WalletCtx>(null as unknown as WalletCtx);

interface LocalWallet {
    balance: number;
    transactions: WalletTx[];
}

const initialLocal = (): LocalWallet => ({
    balance: DEMO_START_CREDITS,
    transactions: [{ id: 'welcome', type: 'BONUS', amount: DEMO_START_CREDITS, balance: DEMO_START_CREDITS, note: 'Welcome demo credits', createdAt: new Date().toISOString() }],
});

export function WalletProvider({ children }: { children: ReactNode }) {
    const { liveMode, user, ready } = useAuth();
    const [local, setLocal] = useState<LocalWallet>({ balance: DEMO_START_CREDITS, transactions: [] });
    const [remote, setRemote] = useState<LocalWallet | null>(null);

    useEffect(() => {
        const saved = readJSON<LocalWallet | null>(KEYS.wallet, null);
        const value = saved && typeof saved.balance === 'number' ? saved : initialLocal();
        setLocal(value);
        if (!saved) writeJSON(KEYS.wallet, value);
    }, []);

    const saveLocal = (w: LocalWallet) => {
        setLocal(w);
        writeJSON(KEYS.wallet, w);
    };

    const refresh = useCallback(async () => {
        if (!liveMode) return;
        try {
            setRemote(await api<LocalWallet>('/users/me/wallet'));
        } catch {
            /* keep last known */
        }
    }, [liveMode]);

    useEffect(() => {
        if (liveMode) refresh();
        else setRemote(null);
    }, [liveMode, user?.id, refresh]);

    const topUp = async (amount: number) => {
        if (!(amount > 0 && amount <= MAX_TOP_UP)) throw new Error(`Choose between 1 and ${MAX_TOP_UP} credits`);
        if (liveMode) {
            await api('/users/me/wallet/top-up', { method: 'POST', json: { amount } });
            await refresh();
            return;
        }
        if (local.balance + amount > MAX_BALANCE) throw new Error(`Demo wallet is capped at ${MAX_BALANCE} credits`);
        const balance = local.balance + amount;
        saveLocal({
            balance,
            transactions: [{ id: `tx-${Date.now()}`, type: 'TOP_UP' as const, amount, balance, note: 'Demo credits added', createdAt: new Date().toISOString() }, ...local.transactions].slice(0, 50),
        });
    };

    const spendLocal = (amount: number, note: string) => {
        if (amount <= 0 || local.balance < amount) return false;
        const balance = Math.round((local.balance - amount) * 100) / 100;
        saveLocal({
            balance,
            transactions: [{ id: `tx-${Date.now()}`, type: 'PAYMENT' as const, amount: -amount, balance, note, createdAt: new Date().toISOString() }, ...local.transactions].slice(0, 50),
        });
        return true;
    };

    // Signed in and online (or still probing): the account balance, last known from the session until
    // the API answers. Guest or API offline: this kiosk's local demo wallet, which offline checkout spends.
    const accountView = user && (liveMode || !ready);
    const view = accountView ? remote ?? { balance: Number(user.walletBalance) || 0, transactions: [] } : local;
    return (
        <WalletContext.Provider value={{ balance: view.balance, transactions: view.transactions, live: liveMode && !!remote, topUp, spendLocal, refresh }}>
            {children}
        </WalletContext.Provider>
    );
}

export const useWallet = () => useContext(WalletContext);
