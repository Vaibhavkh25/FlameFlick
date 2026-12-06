// FlameFlick — convert Prisma rows (Decimal fields) into plain JSON-friendly objects.
import { MenuItem, Vendor } from '@prisma/client';

const num = (v: unknown) => (v === null || v === undefined ? v : Number(v));

export function serializeVendor<T extends Partial<Vendor>>(v: T) {
    return { ...v, rating: num(v.rating), commissionPercent: num(v.commissionPercent) };
}

export function serializeMenuItem<T extends Partial<MenuItem>>(m: T) {
    return { ...m, price: num(m.price), proteinG: num(m.proteinG), carbsG: num(m.carbsG), fatG: num(m.fatG) };
}

export function serializeOrder<T extends Record<string, any>>(o: T) {
    const out: Record<string, any> = { ...o };
    for (const k of ['subtotal', 'discount', 'platformFee', 'tax', 'totalAmount']) if (k in out) out[k] = num(out[k]);
    if (Array.isArray(out.items)) {
        out.items = out.items.map((i: any) => ({
            ...i,
            itemPrice: num(i.itemPrice),
            ...(i.menuItem ? { menuItem: serializeMenuItem(i.menuItem) } : {}),
            ...(i.vendor ? { vendor: serializeVendor(i.vendor) } : {}),
        }));
    }
    return out as T;
}
