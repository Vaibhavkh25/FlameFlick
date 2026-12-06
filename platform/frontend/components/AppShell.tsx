// FlameFlick — page chrome: top bar (brand, mode, wallet, account) + floating bottom navigation
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ReactNode } from 'react';
import Logo from './Logo';
import { IconCart, IconHome, IconOrders, IconWallet } from './Icons';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useWallet } from '../contexts/WalletContext';

interface AppShellProps {
    title?: string;
    children: ReactNode;
    narrow?: boolean;
}

const NAV = [
    { href: '/', label: 'Menu', icon: IconHome },
    { href: '/cart', label: 'Cart', icon: IconCart },
    { href: '/orders', label: 'Orders', icon: IconOrders },
    { href: '/wallet', label: 'Wallet', icon: IconWallet },
];

export default function AppShell({ title, children, narrow }: AppShellProps) {
    const router = useRouter();
    const { user, liveMode, apiOnline, ready } = useAuth();
    const { count } = useCart();
    const { balance } = useWallet();
    const initial = (user?.fullName || 'Guest').trim().charAt(0).toUpperCase();

    return (
        <div className="shell">
            <Head>
                <title>{title ? `${title} | FlameFlick` : 'FlameFlick — touchless food ordering'}</title>
            </Head>
            <a href="#main" className="visually-hidden">
                Skip to content
            </a>
            <header className="topbar">
                <div className="topbar__inner">
                    <Link href="/" aria-label="FlameFlick home">
                        <Logo />
                    </Link>
                    {ready && (
                        <span
                            className={`mode-badge ${liveMode ? 'mode-badge--live' : 'mode-badge--demo'} hidden sm:inline-flex`}
                            title={liveMode ? 'Orders are sent to the FlameFlick API' : apiOnline ? 'Sign in to place live orders' : 'API offline — using sample menu and local demo orders'}
                        >
                            {liveMode ? 'Live' : 'Demo mode'}
                        </span>
                    )}
                    <span className="topbar__spacer" />
                    {user && user.role !== 'CUSTOMER' && (
                        <Link href={user.role === 'VENDOR' ? '/vendor-panel' : '/admin'} className="btn btn--ghost signin-btn">
                            {user.role === 'VENDOR' ? 'Vendor panel' : 'Admin'}
                        </Link>
                    )}
                    {user?.role !== 'VENDOR' && (
                        <Link href="/wallet" className="wallet-pill" aria-label={`FlameFlick Wallet: ${balance} demo credits`}>
                            <span className="wallet-pill__coin" aria-hidden>
                                F
                            </span>
                            {balance.toLocaleString()}
                            <span className="wallet-pill__unit hidden sm:inline">credits</span>
                        </Link>
                    )}
                    {!user && apiOnline && (
                        <Link href="/login" className="btn btn--ghost signin-btn">
                            Sign in
                        </Link>
                    )}
                    <Link href="/profile" className="avatar" aria-label="Profile and settings">
                        {initial}
                    </Link>
                </div>
            </header>

            <main id="main" className={`page${narrow ? ' page--narrow' : ''}`}>
                {children}
            </main>

            <nav className="bottom-nav" aria-label="Primary">
                {NAV.map(({ href, label, icon: Icon }) => {
                    const active = href === '/' ? router.pathname === '/' || router.pathname.startsWith('/vendor/') || router.pathname.startsWith('/item') : router.pathname.startsWith(href);
                    return (
                        <Link key={href} href={href} className={`nav-item${active ? ' nav-item--active' : ''}`} aria-current={active ? 'page' : undefined}>
                            <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
                            {label}
                            {href === '/cart' && count > 0 && <span className="nav-badge">{count > 99 ? '99+' : count}</span>}
                        </Link>
                    );
                })}
            </nav>
        </div>
    );
}
