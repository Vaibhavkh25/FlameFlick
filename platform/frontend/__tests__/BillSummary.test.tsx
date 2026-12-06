import { render, screen } from '@testing-library/react';
import BillSummary from '../components/BillSummary';
import { computeTotals } from '../lib/pricing';

describe('BillSummary', () => {
    it('shows the promo line and the total', () => {
        const totals = computeTotals([{ price: 100, quantity: 2 }], 'FLAME10');
        render(<BillSummary totals={totals} />);
        expect(screen.getByText('Promo FLAME10')).toBeInTheDocument();
        expect(screen.getByTestId('cart-total')).toHaveTextContent(`₹${totals.total}`);
    });

    it('hides the promo line without a discount', () => {
        render(<BillSummary totals={computeTotals([{ price: 50, quantity: 1 }], null)} />);
        expect(screen.queryByText(/Promo/)).not.toBeInTheDocument();
    });
});
