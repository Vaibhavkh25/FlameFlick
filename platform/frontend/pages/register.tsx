// FlameFlick — create a customer or vendor account
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FormEvent, useEffect, useState } from 'react';
import AuthLayout, { homeFor, safeNext } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';

type AccountType = 'customer' | 'vendor';

const TYPES: { value: AccountType; icon: string; title: string; text: string }[] = [
    { value: 'customer', icon: '🍽️', title: 'Customer', text: 'Order food and collect it with a pickup code' },
    { value: 'vendor', icon: '🏪', title: 'Vendor', text: 'Sell from your outlet and manage your menu' },
];

export default function RegisterPage() {
    const router = useRouter();
    const { register, registerVendor, apiOnline } = useAuth();
    const [type, setType] = useState<AccountType>('customer');
    const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '', outletName: '', location: '', cuisine: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const next = safeNext(router.query.next);

    useEffect(() => {
        if (router.query.type === 'vendor') setType('vendor');
    }, [router.query.type]);

    const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (form.password !== form.confirm) {
            setError('The two passwords do not match.');
            return;
        }
        setBusy(true);
        const base = {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            password: form.password,
            ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        };
        try {
            const user =
                type === 'customer'
                    ? await register(base)
                    : await registerVendor({
                          ...base,
                          outletName: form.outletName.trim(),
                          ...(form.location.trim() ? { location: form.location.trim() } : {}),
                          cuisine: form.cuisine
                              .split(',')
                              .map((c) => c.trim())
                              .filter(Boolean)
                              .slice(0, 6),
                      });
            router.push(homeFor(user, next));
        } catch (err: any) {
            setError(err?.message ?? 'Could not create the account');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthLayout
            title="Create account"
            heading="Create your account"
            intro="One account works on every FlameFlick kiosk at your venue."
            perks={
                type === 'customer'
                    ? ['New customers start with demo wallet credits to try ordering', 'Track orders live and see your pickup code', 'See calories and macros from what you order']
                    : ['Your outlet is reviewed by an admin before customers can see it', 'Add your menu while you wait for approval', 'Accept orders, update their status and confirm pickups']
            }
        >
            <form className="panel" onSubmit={submit}>
                <div className="role-pick" role="radiogroup" aria-label="Account type">
                    {TYPES.map((t) => (
                        <button key={t.value} type="button" role="radio" aria-checked={type === t.value} className="role-card" onClick={() => setType(t.value)}>
                            <span className="role-card__icon" aria-hidden>
                                {t.icon}
                            </span>
                            <strong>{t.title}</strong>
                            <span>{t.text}</span>
                        </button>
                    ))}
                </div>

                <div className="form-grid">
                    <div className="field field--wide">
                        <label htmlFor="name">Full name</label>
                        <input id="name" value={form.fullName} onChange={set('fullName')} autoComplete="name" required minLength={2} maxLength={80} data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="email">Email</label>
                        <input id="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="phone">Phone (optional)</label>
                        <input id="phone" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" pattern="[0-9+\-\s]{7,20}" data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="password">Password</label>
                        <input id="password" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required minLength={8} maxLength={128} data-gesture-ignore />
                        <span className="field__hint">At least 8 characters</span>
                    </div>
                    <div className="field">
                        <label htmlFor="confirm">Confirm password</label>
                        <input id="confirm" type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required minLength={8} data-gesture-ignore />
                    </div>
                </div>

                {type === 'vendor' && (
                    <>
                        <h2 className="panel__title" style={{ marginTop: 8 }}>
                            Your outlet
                        </h2>
                        <div className="form-grid">
                            <div className="field field--wide">
                                <label htmlFor="outlet">Outlet name</label>
                                <input id="outlet" value={form.outletName} onChange={set('outletName')} required minLength={2} maxLength={80} data-gesture-ignore />
                            </div>
                            <div className="field">
                                <label htmlFor="location">Location (optional)</label>
                                <input id="location" value={form.location} onChange={set('location')} placeholder="Food court, counter 3" maxLength={120} data-gesture-ignore />
                            </div>
                            <div className="field">
                                <label htmlFor="cuisine">Cuisines (optional)</label>
                                <input id="cuisine" value={form.cuisine} onChange={set('cuisine')} placeholder="South Indian, Beverages" data-gesture-ignore />
                                <span className="field__hint">Separate with commas, up to 6</span>
                            </div>
                        </div>
                    </>
                )}

                {error && (
                    <div className="notice notice--error" role="alert" style={{ marginBottom: 12 }}>
                        {error}
                    </div>
                )}
                <button type="submit" className="btn btn--primary btn--block" disabled={busy || !apiOnline}>
                    {busy ? 'Creating account…' : type === 'customer' ? 'Create customer account' : 'Create vendor account'}
                </button>
                <p className="auth__switch">
                    Already have an account?{' '}
                    <Link className="link" href={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`}>
                        Sign in
                    </Link>
                </p>
            </form>
        </AuthLayout>
    );
}
