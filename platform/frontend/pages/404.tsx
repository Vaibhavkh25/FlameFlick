import Link from 'next/link';
import AppShell from '../components/AppShell';

export default function NotFound() {
    return (
        <AppShell title="Page not found" narrow>
            <div className="empty">
                <div className="empty__glyph" aria-hidden>
                    🧭
                </div>
                <h2>This page doesn&apos;t exist</h2>
                <p>The link may be old. Head back to the menu to keep ordering.</p>
                <Link className="btn btn--primary" href="/" data-gesture-confirm>
                    Back to the menu
                </Link>
            </div>
        </AppShell>
    );
}
