// FlameFlick — sign in (customers, vendors and admins use the same form)
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FormEvent, useState } from 'react';
import AuthLayout, { homeFor, safeNext } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
    const router = useRouter();
    const { login, apiOnline } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const next = safeNext(router.query.next);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const user = await login(email.trim(), password);
            router.push(homeFor(user, next));
        } catch (err: any) {
            setError(err?.message ?? 'Could not sign in');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthLayout
            title="Sign in"
            heading="Welcome back"
            intro="Sign in to send orders straight to the kitchen and keep your wallet and history on every kiosk."
            perks={['Customers: order, pay with your wallet and collect with a pickup code', 'Vendors: manage your outlet, menu and incoming orders', 'Admins: approve vendors and run settlements']}
        >
            <form className="panel" onSubmit={submit}>
                <h2 className="panel__title">Sign in</h2>
                <div className="field">
                    <label htmlFor="email">Email</label>
                    <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="password">Password</label>
                    <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required data-gesture-ignore />
                </div>
                {error && (
                    <div className="notice notice--error" role="alert" style={{ marginBottom: 12 }}>
                        {error}
                    </div>
                )}
                <button type="submit" className="btn btn--primary btn--block" disabled={busy || !apiOnline}>
                    {busy ? 'Signing in…' : 'Sign in'}
                </button>
                <p className="auth__switch">
                    New to FlameFlick?{' '}
                    <Link className="link" href={next === '/' ? '/register' : `/register?next=${encodeURIComponent(next)}`}>
                        Create an account
                    </Link>
                </p>
            </form>
        </AuthLayout>
    );
}
