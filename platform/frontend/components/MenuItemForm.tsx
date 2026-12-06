// FlameFlick — add or edit a menu item (vendor panel)
import { FormEvent, useState } from 'react';
import Modal from './Modal';
import { api } from '../lib/api';

export interface StaffMenuItem {
    id: string;
    vendorId: string;
    name: string;
    description?: string | null;
    imageUrl?: string | null;
    category: string;
    price: number;
    isVeg: boolean;
    isBestseller: boolean;
    isAvailable: boolean;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
}

export const CATEGORIES = ['snacks', 'beverages', 'rice', 'noodles', 'wraps', 'burgers', 'bowls', 'south-indian', 'desserts'];

const blank = { name: '', description: '', imageUrl: '', category: 'snacks', price: '', isVeg: true, isBestseller: false, isAvailable: true, calories: '', proteinG: '', carbsG: '', fatG: '' };

export default function MenuItemForm({ vendorId, item, onClose, onSaved }: { vendorId: string; item: StaffMenuItem | null; onClose: () => void; onSaved: () => void }) {
    const [form, setForm] = useState(() =>
        item
            ? {
                  name: item.name,
                  description: item.description ?? '',
                  imageUrl: item.imageUrl ?? '',
                  category: item.category,
                  price: String(item.price),
                  isVeg: item.isVeg,
                  isBestseller: item.isBestseller,
                  isAvailable: item.isAvailable,
                  calories: String(item.calories || ''),
                  proteinG: String(item.proteinG || ''),
                  carbsG: String(item.carbsG || ''),
                  fatG: String(item.fatG || ''),
              }
            : blank,
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const text = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
    const flag = (key: 'isVeg' | 'isBestseller' | 'isAvailable') => (e: { target: { checked: boolean } }) => setForm((f) => ({ ...f, [key]: e.target.checked }));
    const n = (v: string) => (v.trim() === '' ? 0 : Number(v));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const body = {
            name: form.name.trim(),
            description: form.description.trim(),
            imageUrl: form.imageUrl.trim() || undefined,
            category: form.category,
            price: Math.round(n(form.price) * 100) / 100,
            isVeg: form.isVeg,
            isBestseller: form.isBestseller,
            isAvailable: form.isAvailable,
            calories: Math.round(n(form.calories)),
            proteinG: n(form.proteinG),
            carbsG: n(form.carbsG),
            fatG: n(form.fatG),
        };
        try {
            if (item) await api(`/menu/${item.id}`, { method: 'PATCH', json: body });
            else await api('/menu', { method: 'POST', json: { ...body, vendorId } });
            onSaved();
        } catch (err: any) {
            setError(err?.message ?? 'Could not save the item');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal title={item ? `Edit ${item.name}` : 'Add a menu item'} onClose={onClose} wide>
            <form onSubmit={submit}>
                <h2 className="panel__title">{item ? 'Edit item' : 'Add a menu item'}</h2>
                <div className="form-grid">
                    <div className="field field--wide">
                        <label htmlFor="mi-name">Name</label>
                        <input id="mi-name" value={form.name} onChange={text('name')} required minLength={2} maxLength={80} data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-price">Price</label>
                        <input id="mi-price" type="number" inputMode="decimal" min={0} step="0.01" value={form.price} onChange={text('price')} required data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-cat">Category</label>
                        <select id="mi-cat" value={form.category} onChange={text('category')} data-gesture-ignore>
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c.replace('-', ' ')}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="field field--wide">
                        <label htmlFor="mi-desc">Description (optional)</label>
                        <textarea id="mi-desc" value={form.description} onChange={text('description')} maxLength={300} data-gesture-ignore />
                    </div>
                    <div className="field field--wide">
                        <label htmlFor="mi-img">Image URL (optional)</label>
                        <input id="mi-img" type="url" value={form.imageUrl} onChange={text('imageUrl')} placeholder="https://…" data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-cal">Calories (kcal)</label>
                        <input id="mi-cal" type="number" min={0} step="1" value={form.calories} onChange={text('calories')} data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-pro">Protein (g)</label>
                        <input id="mi-pro" type="number" min={0} step="0.1" value={form.proteinG} onChange={text('proteinG')} data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-carb">Carbs (g)</label>
                        <input id="mi-carb" type="number" min={0} step="0.1" value={form.carbsG} onChange={text('carbsG')} data-gesture-ignore />
                    </div>
                    <div className="field">
                        <label htmlFor="mi-fat">Fat (g)</label>
                        <input id="mi-fat" type="number" min={0} step="0.1" value={form.fatG} onChange={text('fatG')} data-gesture-ignore />
                    </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', marginBottom: 12 }}>
                    <label className="checkbox">
                        <input type="checkbox" checked={form.isVeg} onChange={flag('isVeg')} /> Vegetarian
                    </label>
                    <label className="checkbox">
                        <input type="checkbox" checked={form.isBestseller} onChange={flag('isBestseller')} /> Bestseller
                    </label>
                    <label className="checkbox">
                        <input type="checkbox" checked={form.isAvailable} onChange={flag('isAvailable')} /> Show on the menu
                    </label>
                </div>
                {error && (
                    <div className="notice notice--error" role="alert" style={{ marginBottom: 12 }}>
                        {error}
                    </div>
                )}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn--ghost" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn--primary" disabled={busy}>
                        {busy ? 'Saving…' : item ? 'Save item' : 'Add item'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
