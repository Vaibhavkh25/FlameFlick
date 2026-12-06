// FlameFlick — one vendor's lines in the cart (multi-vendor carts render several groups)
import type { CartLine } from '../lib/cart';
import { formatMoney } from '../lib/config';
import { MAX_QTY_PER_ITEM } from '../lib/pricing';

interface CartGroupProps {
    vendorName: string;
    lines: CartLine[];
    onSetQty: (id: string, qty: number) => void;
}

export default function CartGroup({ vendorName, lines, onSetQty }: CartGroupProps) {
    const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    return (
        <section className="cart-group" aria-label={`Items from ${vendorName}`}>
            <div className="cart-group__head">
                <h3>{vendorName}</h3>
                <span className="cart-group__sub">{formatMoney(subtotal)}</span>
            </div>
            {lines.map((line) => (
                <div key={line.id} className="cart-line" data-cart-line={line.id}>
                    <img className="cart-line__thumb" src={line.image} alt="" />
                    <div className="cart-line__info">
                        <div className="cart-line__name">
                            <span className={`veg-badge veg-badge--inline ${line.isVeg ? 'veg' : 'nonveg'}`} aria-hidden>
                                <span className="dot" />
                            </span>
                            {line.name}
                        </div>
                        <div className="cart-line__price">
                            {formatMoney(line.price)} × {line.quantity} = {formatMoney(line.price * line.quantity)}
                        </div>
                    </div>
                    <div className="qty qty--sm" role="group" aria-label={`Quantity of ${line.name}`}>
                        <button type="button" data-gesture-remove onClick={() => onSetQty(line.id, line.quantity - 1)} aria-label={line.quantity === 1 ? `Remove ${line.name}` : `One less ${line.name}`}>
                            −
                        </button>
                        <span className="qty__val" aria-live="polite">
                            {line.quantity}
                        </span>
                        <button type="button" onClick={() => onSetQty(line.id, line.quantity + 1)} disabled={line.quantity >= MAX_QTY_PER_ITEM} aria-label={`One more ${line.name}`}>
                            +
                        </button>
                    </div>
                </div>
            ))}
        </section>
    );
}
