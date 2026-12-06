// FlameFlick — itemised bill (subtotal, promo, fee, tax, total)
import type { Totals } from '../lib/pricing';
import { config, formatMoney } from '../lib/config';

export default function BillSummary({ totals }: { totals: Totals }) {
    return (
        <div className="bill" data-testid="bill">
            <div className="bill__row">
                <span>Item total</span>
                <span>{formatMoney(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
                <div className="bill__row bill__row--saving">
                    <span>Promo {totals.promoCode}</span>
                    <span>−{formatMoney(totals.discount)}</span>
                </div>
            )}
            <div className="bill__row">
                <span>Platform fee</span>
                <span>{formatMoney(totals.platformFee)}</span>
            </div>
            <div className="bill__row">
                <span>Tax ({config.taxPercent}%)</span>
                <span>{formatMoney(totals.tax)}</span>
            </div>
            <div className="bill__row bill__row--total">
                <span>To pay</span>
                <span data-testid="cart-total">{formatMoney(totals.total)}</span>
            </div>
        </div>
    );
}
