// FlameFlick — authentication + API connectivity.
// Signed-in users order through the API; guests (or an unreachable API) use offline demo mode.
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api, checkApiHealth, setAuthToken } from '../lib/api';
import { KEYS, readJSON, removeKey, writeJSON } from '../lib/storage';

export interface User {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    role: 'CUSTOMER' | 'VENDOR' | 'ADMIN';
    vendorId: string | null;
    walletBalance: number;
}

export interface RegisterData {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
}

export interface VendorRegisterData extends RegisterData {
    outletName: string;
    location?: string;
    cuisine?: string[];
}

interface AuthCtx {
    user: User | null;
    apiOnline: boolean;
    ready: boolean;
    /** True when orders/payments go through the API (online + signed in). */
    liveMode: boolean;
    login: (email: string, password: string) => Promise<User>;
    register: (data: RegisterData) => Promise<User>;
    /** Creates a vendor account plus an outlet that waits for admin approval. */
    registerVendor: (data: VendorRegisterData) => Promise<User>;
    updateProfile: (data: { fullName?: string; phone?: string }) => Promise<void>;
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
    logout: () => void;
    refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx>(null as unknown as AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [apiOnline, setApiOnline] = useState(false);
    const [ready, setReady] = useState(false);

    const applySession = useCallback((token: string | null, u: User | null) => {
        setAuthToken(token);
        setUser(u);
        if (token && u) writeJSON(KEYS.auth, { token, user: u });
        else removeKey(KEYS.auth);
    }, []);

    const refreshUser = useCallback(async () => {
        try {
            const me = await api<User>('/users/me');
            setUser(me);
            const saved = readJSON<{ token: string } | null>(KEYS.auth, null);
            if (saved) writeJSON(KEYS.auth, { token: saved.token, user: me });
        } catch (e: any) {
            if (e?.status === 401) applySession(null, null); // token expired
        }
    }, [applySession]);

    useEffect(() => {
        const saved = readJSON<{ token: string; user: User } | null>(KEYS.auth, null);
        if (saved?.token) {
            setAuthToken(saved.token);
            setUser(saved.user);
        }
        let cancelled = false;
        const probe = async () => {
            const ok = await checkApiHealth();
            if (cancelled) return;
            setApiOnline(ok);
            setReady(true);
        };
        probe();
        const id = setInterval(probe, 30000);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, []);

    useEffect(() => {
        if (apiOnline && user) refreshUser();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiOnline]);

    const login = async (email: string, password: string) => {
        const res = await api<{ access_token: string; user: User }>('/auth/login', { method: 'POST', json: { email, password } });
        applySession(res.access_token, res.user);
        return res.user;
    };

    const register = async (data: RegisterData) => {
        const res = await api<{ access_token: string; user: User }>('/auth/register', { method: 'POST', json: data });
        applySession(res.access_token, res.user);
        return res.user;
    };

    const registerVendor = async (data: VendorRegisterData) => {
        const res = await api<{ access_token: string; user: User }>('/auth/register/vendor', { method: 'POST', json: data });
        applySession(res.access_token, res.user);
        return res.user;
    };

    const updateProfile = async (data: { fullName?: string; phone?: string }) => {
        const me = await api<User>('/users/me', { method: 'PATCH', json: data });
        setUser(me);
        const saved = readJSON<{ token: string } | null>(KEYS.auth, null);
        if (saved) writeJSON(KEYS.auth, { token: saved.token, user: me });
    };

    const changePassword = async (currentPassword: string, newPassword: string) => {
        await api('/users/me/password', { method: 'POST', json: { currentPassword, newPassword } });
    };

    return (
        <AuthContext.Provider
            value={{ user, apiOnline, ready, liveMode: apiOnline && !!user, login, register, registerVendor, updateProfile, changePassword, logout: () => applySession(null, null), refreshUser }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
