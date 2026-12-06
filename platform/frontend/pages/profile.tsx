// FlameFlick — profile and kiosk settings
import Link from 'next/link';
import AccountSection from '../components/AccountSection';
import AppShell from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { useGestures } from '../contexts/GestureContext';
import { useTheme } from '../contexts/ThemeContext';

function Row({ icon, title, sub, href, onClick, right }: { icon: string; title: string; sub?: string; href?: string; onClick?: () => void; right?: React.ReactNode }) {
    const body = (
        <>
            <span className="row-link__icon" aria-hidden>
                {icon}
            </span>
            <span className="row-link__text">
                {title}
                {sub && <span className="row-link__sub">{sub}</span>}
            </span>
            {right}
        </>
    );
    if (href)
        return (
            <Link className="row-link" href={href}>
                {body}
            </Link>
        );
    return (
        <button type="button" className="row-link" onClick={onClick}>
            {body}
        </button>
    );
}

export default function ProfilePage() {
    const { user, logout, apiOnline } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const gesture = useGestures();


    return (
        <AppShell title="Profile" narrow>
            <h1 className="page-title">{user ? user.fullName : 'Guest'}</h1>
            <p className="page-lede">{user ? `${user.email}, ${user.role.toLowerCase()} account` : 'You are ordering as a guest in offline demo mode.'}</p>

            <div className="panel">
                {!user && <Row icon="🔑" title="Sign in" sub={apiOnline ? 'Send orders to vendors and keep your history' : 'Server offline right now'} href="/login" />}
                {!user && <Row icon="✨" title="Create an account" sub="As a customer, or as a vendor with your own outlet" href="/register" />}
                <Row icon="🧾" title="Orders" sub="Status and pickup codes" href="/orders" />
                <Row icon="🔥" title="FlameFlick Wallet" sub="Demo credits" href="/wallet" />
                <Row icon="🥗" title="Nutrition" sub="Calories and macros from your orders" href="/nutrition" />
                {user?.role === 'VENDOR' && <Row icon="🏪" title="Vendor panel" sub="Orders, menu and outlet settings" href="/vendor-panel" />}
                {user?.role === 'ADMIN' && <Row icon="📊" title="Admin dashboard" sub="Vendor approvals, sales and settlements" href="/admin" />}
                {user?.role === 'ADMIN' && <Row icon="🏪" title="Vendor panel" sub="Run any outlet's orders and menu" href="/vendor-panel" />}
            </div>

            {user && apiOnline && <AccountSection />}

            <div className="section-head">
                <h2>Kiosk settings</h2>
            </div>
            <div className="panel">
                <Row icon="✋" title="Gesture control" sub="Use the kiosk camera instead of touching the screen" onClick={gesture.toggle} right={<span className="switch" role="switch" aria-checked={gesture.enabled} aria-label="Gesture control" />} />
                <div className="row-link" style={{ cursor: 'default' }}>
                    <span className="row-link__icon" aria-hidden>
                        👆
                    </span>
                    <span className="row-link__text">
                        Gesture style
                        <span className="row-link__sub">{gesture.style === 'pointer' ? 'A cursor follows your hand; make a fist to click' : 'Hold up 1 to 5 fingers to move, select and confirm'}</span>
                    </span>
                    <span className="chips" role="radiogroup" aria-label="Gesture style" style={{ margin: 0, flexWrap: 'nowrap' }}>
                        {(
                            [
                                ['pointer', 'Hand cursor'],
                                ['fingers', 'Finger counts'],
                            ] as const
                        ).map(([value, label]) => (
                            <button key={value} type="button" role="radio" aria-checked={gesture.style === value} className={`chip${gesture.style === value ? ' chip--active' : ''}`} onClick={() => gesture.setStyle(value)}>
                                {label}
                            </button>
                        ))}
                    </span>
                </div>
                <Row icon="❔" title="Gesture guide" sub="How to use gestures in the current style" onClick={gesture.openGuide} />
                <Row icon={isDark ? '🌙' : '☀️'} title="Dark theme" onClick={toggleTheme} right={<span className="switch" role="switch" aria-checked={isDark} aria-label="Dark theme" />} />
            </div>

            {user && (
                <button type="button" className="btn btn--ghost btn--block" style={{ marginTop: 20 }} onClick={logout}>
                    Sign out
                </button>
            )}
        </AppShell>
    );
}
