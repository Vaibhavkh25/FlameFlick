// FlameFlick — offline demo orders (stored in this browser only).
import { KEYS, readJSON, writeJSON } from './storage';
import type { CartLine } from './cart';
import type { Totals } from './pricing';

export type OrderStatus = 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';

export interface KioskOrder {
    id: string;
    source: 'api' | 'demo';
    createdAt: string;
    orderStatus: OrderStatus;
    paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
    paymentMethod: 'DEMO_WALLET' | 'RAZORPAY' | null;
    pickupCode: string;
    total: number;
    lines: { name: string; quantity: number; price: number; vendorName: string }[];
}

export function randomPickupCode(): string {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
}

export function createDemoOrder(cart: CartLine[], totals: Totals): KioskOrder {
    const order: KioskOrder = {
        id: `DEMO-${Date.now().toString(36).toUpperCase()}`,
        source: 'demo',
        createdAt: new Date().toISOString(),
        orderStatus: 'CONFIRMED',
        paymentStatus: 'PAID',
        paymentMethod: 'DEMO_WALLET',
        pickupCode: randomPickupCode(),
        total: totals.total,
        lines: cart.map((l) => ({ name: l.name, quantity: l.quantity, price: l.price, vendorName: l.vendorName })),
    };
    writeJSON(KEYS.orders, [order, ...readJSON<KioskOrder[]>(KEYS.orders, [])].slice(0, 30));
    return order;
}

/** Demo orders advance through the kitchen flow over time so the status screen has something to show. */
export function demoStatus(order: KioskOrder, now = Date.now()): OrderStatus {
    if (order.orderStatus === 'CANCELLED') return 'CANCELLED';
    const mins = (now - new Date(order.createdAt).getTime()) / 60000;
    if (mins > 20) return 'COMPLETED';
    if (mins > 8) return 'READY';
    if (mins > 1) return 'PREPARING';
    return 'CONFIRMED';
}

export function readDemoOrders(): KioskOrder[] {
    return readJSON<KioskOrder[]>(KEYS.orders, []).map((o) => ({ ...o, orderStatus: demoStatus(o) }));
}

export function orderFromApi(o: any): KioskOrder {
    return {
        id: o.id,
        source: 'api',
        createdAt: o.createdAt,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod ?? null,
        pickupCode: o.pickupCode,
        total: Number(o.totalAmount),
        lines: (o.items ?? []).map((i: any) => ({
            name: i.menuItem?.name ?? 'Item',
            quantity: i.quantity,
            price: Number(i.itemPrice),
            vendorName: i.vendor?.name ?? '',
        })),
    };
}
