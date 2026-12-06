import { addToCart, groupByVendor, itemCount, sanitizeCart, setQuantity } from '../lib/cart';
import { sampleMenu } from '../lib/catalog';
import { MAX_QTY_PER_ITEM } from '../lib/pricing';

const [a, b] = sampleMenu;
const other = sampleMenu.find((m) => m.vendorId !== a.vendorId)!;

describe('cart', () => {
    it('merges repeat adds into one line', () => {
        let cart = addToCart([], a, 'V1');
        cart = addToCart(cart, a, 'V1', 2);
        expect(cart).toHaveLength(1);
        expect(cart[0].quantity).toBe(3);
    });

    it('caps quantity and removes at zero', () => {
        let cart = addToCart([], a, 'V1', 999);
        expect(cart[0].quantity).toBe(MAX_QTY_PER_ITEM);
        cart = setQuantity(cart, a.id, 0);
        expect(cart).toHaveLength(0);
    });

    it('groups lines by vendor with subtotals', () => {
        let cart = addToCart([], a, 'V1');
        cart = addToCart(cart, b, b.vendorId === a.vendorId ? 'V1' : 'V2');
        cart = addToCart(cart, other, 'V2', 2);
        const groups = groupByVendor(cart);
        expect(groups.length).toBeGreaterThanOrEqual(2);
        expect(groups.reduce((s, g) => s + g.subtotal, 0)).toBe(a.price + b.price + other.price * 2);
        expect(itemCount(cart)).toBe(4);
    });

    it('drops malformed stored lines', () => {
        expect(sanitizeCart('nope')).toEqual([]);
        expect(sanitizeCart([{ id: 'x', price: -1, quantity: 1 }, { id: 'y', price: 10, quantity: 2 }, { price: 3 }])).toHaveLength(1);
    });
});
