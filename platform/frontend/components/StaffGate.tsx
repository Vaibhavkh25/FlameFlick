// FlameFlick — gate for staff-only screens (vendor panel, admin). The API enforces roles too.
import Link from 'next/link';
import { ReactNode } from 'react';
import { useAuth, User } from '../contexts/AuthContext';

export default function StaffGate({ roles, children }: { roles: User['role'][]; children: ReactNode }) {
    const { user, apiOnline, ready } = useAuth();
    if (!ready) return <div className="skeleton" style={{ height: 200 }} />;
    if (!apiOnline)
        return (
            <div className="empty">
                <div className="empty__glyph" aria-hidden>
                    📡
                </div>
                <h2>The ordering server is offline</h2>
                <p>Staff screens need the FlameFlick API. Start it and set NEXT_PUBLIC_API_URL, then reload.</p>
            </div>
        );
    if (!user || !roles.includes(user.role))
        return (
            <div className="empty">
                <div className="empty__glyph" aria-hidden>
                    🔒
                </div>
                <h2>Staff only</h2>
                <p>Sign in with a {roles.map((r) => r.toLowerCase()).join(' or ')} account to open this screen.</p>
                <Link className="btn btn--primary" href="/login">
                    Sign in
                </Link>
            </div>
        );
    return <>{children}</>;
}
