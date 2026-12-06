// FlameFlick — cart state (persisted per kiosk browser, synced across tabs)
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { addToCart, CartLine, itemCount, sanitizeCart, setQuantity } from '../lib/cart';
import { computeTotals, Totals } from '../lib/pricing';
import { KEYS, readJSON, writeJSON } from '../lib/storage';
import type { MenuItem } from '../lib/catalog';

interface CartCtx {
    lines: CartLine[];
    count: number;
    totals: Totals;
    promoCode: string | null;
    add: (item: MenuItem, vendorName: string, quantity?: number) => void;
    setQty: (id: string, quantity: number) => void;
    remove: (id: string) => void;
    clear: () => void;
    applyPromo: (code: string) => string | null; // returns an error message or null
    clearPromo: () => void;
}

const CartContext = createContext<CartCtx>(null as unknown as CartCtx);

export function CartProvider({ children }: { children: ReactNode }) {
    const [lines, setLines] = useState<CartLine[]>([]);
    const [promoCode, setPromoCode] = useState<string | null>(null);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        setLines(sanitizeCart(readJSON(KEYS.cart, [])));
        setPromoCode(readJSON<string | null>(KEYS.promo, null));
        setHydrated(true);
        const onStorage = (e: StorageEvent) => {
            if (e.key === KEYS.cart) setLines(sanitizeCart(readJSON(KEYS.cart, [])));
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        writeJSON(KEYS.cart, lines);
        writeJSON(KEYS.promo, promoCode);
    }, [lines, promoCode, hydrated]);

    const totals = useMemo(() => computeTotals(lines, promoCode), [lines, promoCode]);

    // A promo can become invalid when the cart shrinks (e.g. minimum subtotal) — drop it.
    useEffect(() => {
        if (promoCode && totals.promoError) setPromoCode(null);
    }, [promoCode, totals.promoError]);

    const add = useCallback((item: MenuItem, vendorName: string, quantity = 1) => setLines((c) => addToCart(c, item, vendorName, quantity)), []);
    const setQty = useCallback((id: string, quantity: number) => setLines((c) => setQuantity(c, id, quantity)), []);

    const applyPromo = (code: string) => {
        const result = computeTotals(lines, code);
        if (result.promoError) return result.promoError;
        setPromoCode(result.promoCode);
        return null;
    };

    return (
        <CartContext.Provider
            value={{
                lines,
                count: itemCount(lines),
                totals,
                promoCode: totals.promoCode,
                add,
                setQty,
                remove: (id) => setQty(id, 0),
                clear: () => {
                    setLines([]);
                    setPromoCode(null);
                },
                applyPromo,
                clearPromo: () => setPromoCode(null),
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export const useCart = () => useContext(CartContext);
