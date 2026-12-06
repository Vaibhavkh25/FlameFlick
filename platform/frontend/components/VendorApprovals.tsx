// FlameFlick — admin: approve, suspend or reactivate outlets
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

interface AdminVendor {
    id: string;
    name: string;
    outletCode: string;
    location: string | null;
    cuisine: string[];
    status: 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    isOpen: boolean;
    createdAt: string;
    _count?: { menuItems: number };
    staff: { fullName: string; email: string; phone: string | null }[];
}

const LABEL: Record<AdminVendor['status'], string> = { PENDING: 'waiting for approval', ACTIVE: 'approved', INACTIVE: 'inactive', SUSPENDED: 'suspended' };

export default function VendorApprovals() {
    const [vendors, setVendors] = useState<AdminVendor[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setVendors(await api<AdminVendor[]>('/vendors/admin/all'));
            setError(null);
        } catch (e: any) {
            setError(e?.message ?? 'Could not load outlets');
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const setStatus = async (v: AdminVendor, status: 'ACTIVE' | 'SUSPENDED') => {
        setBusyId(v.id);
        try {
            await api(`/vendors/${v.id}/status`, { method: 'PATCH', json: { status } });
            await load();
        } catch (e: any) {
            setError(e?.message ?? 'Could not update the outlet');
        } finally {
            setBusyId(null);
        }
    };

    const pending = vendors.filter((v) => v.status === 'PENDING').length;

    return (
        <div className="panel" style={{ marginBottom: 18 }}>
            <h2 className="panel__title">Outlets {pending > 0 ? `(${pending} waiting for approval)` : `(${vendors.length})`}</h2>
            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 12 }}>
                    {error}
                </div>
            )}
            {vendors.length === 0 && !error && <p className="hint">No outlets yet.</p>}
            {vendors.map((v) => {
                const owner = v.staff[0];
                return (
                    <div key={v.id} className="vendor-row">
                        <div className="vendor-row__head">
                            <strong>
                                {v.name} <span className="hint">{v.outletCode}</span>
                            </strong>
                            <span className={`status status--${v.status}`}>{LABEL[v.status]}</span>
                        </div>
                        <div className="vendor-row__meta">
                            {[v.location, v.cuisine.join(', '), `${v._count?.menuItems ?? 0} menu items`, `joined ${new Date(v.createdAt).toLocaleDateString()}`].filter(Boolean).join('; ')}
                            {owner && (
                                <>
                                    <br />
                                    Contact: {owner.fullName}, {owner.email}
                                    {owner.phone ? `, ${owner.phone}` : ''}
                                </>
                            )}
                        </div>
                        <div className="vendor-row__actions">
                            {v.status !== 'ACTIVE' && (
                                <button type="button" className="btn btn--primary btn--sm" disabled={busyId === v.id} onClick={() => setStatus(v, 'ACTIVE')}>
                                    {v.status === 'PENDING' ? 'Approve' : 'Reactivate'}
                                </button>
                            )}
                            {v.status !== 'SUSPENDED' && (
                                <button type="button" className="btn btn--danger btn--sm" disabled={busyId === v.id} onClick={() => setStatus(v, 'SUSPENDED')}>
                                    {v.status === 'PENDING' ? 'Reject' : 'Suspend'}
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
