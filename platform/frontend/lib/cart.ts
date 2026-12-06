// FlameFlick — pure cart operations (unit-tested in __tests__/cart.test.ts)
import { MAX_QTY_PER_ITEM } from './pricing';
import type { MenuItem } from './catalog';

export interface CartLine {
    id: string;
    vendorId: string;
    vendorName: string;
    name: string;
    image: string;
    price: number;
    isVeg: boolean;
    calories: number;
    quantity: number;
}

const clampQty = (q: number) => Math.max(0, Math.min(MAX_QTY_PER_ITEM, Math.floor(Number.isFinite(q) ? q : 0)));

export function addToCart(cart: CartLine[], item: MenuItem, vendorName: string, quantity = 1): CartLine[] {
    const existing = cart.find((l) => l.id === item.id);
    if (existing) return setQuantity(cart, item.id, existing.quantity + quantity);
    const qty = clampQty(quantity);
    if (qty === 0) return cart;
    return [
        ...cart,
        { id: item.id, vendorId: item.vendorId, vendorName, name: item.name, image: item.image, price: item.price, isVeg: item.isVeg, calories: item.calories, quantity: qty },
    ];
}

/** Set an absolute quantity; 0 (or less) removes the line; values above the limit are capped. */
export function setQuantity(cart: CartLine[], id: string, quantity: number): CartLine[] {
    const qty = clampQty(quantity);
    return qty === 0 ? cart.filter((l) => l.id !== id) : cart.map((l) => (l.id === id ? { ...l, quantity: qty } : l));
}

export function groupByVendor(cart: CartLine[]): { vendorId: string; vendorName: string; lines: CartLine[]; subtotal: number }[] {
    const groups = new Map<string, { vendorId: string; vendorName: string; lines: CartLine[]; subtotal: number }>();
    for (const line of cart) {
        const g = groups.get(line.vendorId) ?? { vendorId: line.vendorId, vendorName: line.vendorName, lines: [], subtotal: 0 };
        g.lines.push(line);
        g.subtotal += line.price * line.quantity;
        groups.set(line.vendorId, g);
    }
    return [...groups.values()];
}

export const itemCount = (cart: CartLine[]) => cart.reduce((s, l) => s + l.quantity, 0);

/** Drop malformed lines (e.g. from an older/corrupted localStorage entry). */
export function sanitizeCart(value: unknown): CartLine[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((l) => l && typeof l.id === 'string' && typeof l.price === 'number' && l.price >= 0)
        .map((l) => ({ ...l, quantity: clampQty(l.quantity) }))
        .filter((l) => l.quantity > 0);
}
