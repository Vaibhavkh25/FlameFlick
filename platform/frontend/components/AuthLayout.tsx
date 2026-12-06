// FlameFlick — shared layout for the sign-in and sign-up screens
import Link from 'next/link';
import { ReactNode } from 'react';
import AppShell from './AppShell';
import { useAuth, User } from '../contexts/AuthContext';

/** Where each role lands after signing in. */
export function homeFor(user: User, next = '/'): string {
    if (user.role === 'VENDOR') return '/vendor-panel';
    if (user.role === 'ADMIN') return '/admin';
    return next;
}

export function safeNext(value: unknown): string {
    return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default function AuthLayout({ title, heading, intro, perks, children }: { title: string; heading: string; intro: string; perks: string[]; children: ReactNode }) {
    const { user, apiOnline, ready } = useAuth();

    if (user) {
        return (
            <AppShell title={title} narrow>
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        👋
                    </div>
                    <h2>You&apos;re signed in as {user.fullName}</h2>
                    <Link className="btn btn--primary" href={homeFor(user)} data-gesture-confirm>
                        {user.role === 'CUSTOMER' ? 'Start ordering' : user.role === 'VENDOR' ? 'Open vendor panel' : 'Open admin dashboard'}
                    </Link>
                </div>
            </AppShell>
        );
    }

    return (
        <AppShell title={title}>
            <div className="auth">
                <section className="auth__intro">
                    <h1>{heading}</h1>
                    <p>{intro}</p>
                    <ul className="auth__perks">
                        {perks.map((p) => (
                            <li key={p}>{p}</li>
                        ))}
                    </ul>
                </section>
                <section>
                    {ready && !apiOnline && (
                        <div className="notice notice--info" style={{ marginBottom: 16 }}>
                            The ordering server isn&apos;t reachable, so accounts are unavailable right now. You can still order as a guest in offline demo mode.
                        </div>
                    )}
                    {children}
                </section>
            </div>
        </AppShell>
    );
}
