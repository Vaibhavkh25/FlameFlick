// FlameFlick — edit profile details and change password (signed-in users, API online)
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

type Msg = { kind: 'success' | 'error'; text: string } | null;

function Message({ msg }: { msg: Msg }) {
    if (!msg) return null;
    return (
        <div className={`notice notice--${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'} style={{ marginBottom: 12 }}>
            {msg.text}
        </div>
    );
}

export function ProfileDetailsForm() {
    const { user, updateProfile } = useAuth();
    const [fullName, setFullName] = useState(user?.fullName ?? '');
    const [phone, setPhone] = useState(user?.phone ?? '');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<Msg>(null);

    useEffect(() => {
        setFullName(user?.fullName ?? '');
        setPhone(user?.phone ?? '');
    }, [user?.fullName, user?.phone]);

    if (!user) return null;
    const changed = fullName.trim() !== user.fullName || phone.trim() !== (user.phone ?? '');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
            await updateProfile({ fullName: fullName.trim(), phone: phone.trim() });
            setMsg({ kind: 'success', text: 'Details saved.' });
        } catch (err: any) {
            setMsg({ kind: 'error', text: err?.message ?? 'Could not save your details' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <form className="panel" onSubmit={submit}>
            <h2 className="panel__title">Your details</h2>
            <div className="form-grid">
                <div className="field">
                    <label htmlFor="pf-name">Full name</label>
                    <input id="pf-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="pf-phone">Phone</label>
                    <input id="pf-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} pattern="[0-9+\-\s]{7,20}" autoComplete="tel" data-gesture-ignore />
                </div>
                <div className="field field--wide">
                    <label htmlFor="pf-email">Email</label>
                    <input id="pf-email" value={user.email} readOnly data-gesture-ignore />
                    <span className="field__hint">Your email is your sign-in name and can&apos;t be changed here.</span>
                </div>
            </div>
            <Message msg={msg} />
            <button type="submit" className="btn btn--primary" disabled={busy || !changed}>
                {busy ? 'Saving…' : 'Save details'}
            </button>
        </form>
    );
}

export function ChangePasswordForm() {
    const { changePassword } = useAuth();
    const [form, setForm] = useState({ current: '', next: '', confirm: '' });
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<Msg>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setMsg(null);
        if (form.next !== form.confirm) {
            setMsg({ kind: 'error', text: 'The new passwords do not match.' });
            return;
        }
        setBusy(true);
        try {
            await changePassword(form.current, form.next);
            setForm({ current: '', next: '', confirm: '' });
            setMsg({ kind: 'success', text: 'Password changed.' });
        } catch (err: any) {
            setMsg({ kind: 'error', text: err?.message ?? 'Could not change the password' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <form className="panel" onSubmit={submit}>
            <h2 className="panel__title">Change password</h2>
            <div className="field">
                <label htmlFor="pw-current">Current password</label>
                <input id="pw-current" type="password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} required autoComplete="current-password" data-gesture-ignore />
            </div>
            <div className="form-grid">
                <div className="field">
                    <label htmlFor="pw-new">New password</label>
                    <input id="pw-new" type="password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} required minLength={8} maxLength={128} autoComplete="new-password" data-gesture-ignore />
                </div>
                <div className="field">
                    <label htmlFor="pw-confirm">Confirm new password</label>
                    <input id="pw-confirm" type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required minLength={8} autoComplete="new-password" data-gesture-ignore />
                </div>
            </div>
            <Message msg={msg} />
            <button type="submit" className="btn btn--ghost" disabled={busy}>
                {busy ? 'Changing…' : 'Change password'}
            </button>
        </form>
    );
}
