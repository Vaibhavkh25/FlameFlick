import { fireEvent, render, screen } from '@testing-library/react';
import ItemCard from '../components/ItemCard';
import type { MenuItem } from '../lib/catalog';

const item: MenuItem = {
    id: 'cc-01',
    vendorId: 'campus-cafe',
    name: 'Paneer Wrap',
    description: 'Grilled paneer with mint chutney',
    image: 'https://example.test/wrap.jpg',
    price: 80,
    isVeg: true,
    calories: 320,
    proteinG: 14,
    carbsG: 38,
    fatG: 10,
    category: 'snacks',
    isAvailable: true,
    isBestseller: true,
};

describe('ItemCard', () => {
    it('shows name, price, macros and bestseller tag', () => {
        render(<ItemCard item={item} />);
        expect(screen.getByText('Paneer Wrap')).toBeInTheDocument();
        expect(screen.getByText('₹80')).toBeInTheDocument();
        expect(screen.getByText('320')).toBeInTheDocument();
        expect(screen.getByText('Bestseller')).toBeInTheDocument();
        expect(screen.getByTitle('Vegetarian')).toBeInTheDocument();
    });

    it('calls onAdd and confirms the add', () => {
        const onAdd = jest.fn();
        render(<ItemCard item={item} onAdd={onAdd} />);
        fireEvent.click(screen.getByRole('button', { name: 'Add Paneer Wrap to cart' }));
        expect(onAdd).toHaveBeenCalledWith(item);
        expect(screen.getByRole('button', { name: 'Add Paneer Wrap to cart' })).toHaveTextContent('Added');
    });

    it('disables the button when sold out', () => {
        render(<ItemCard item={{ ...item, isAvailable: false, isVeg: false }} />);
        const btn = screen.getByRole('button', { name: 'Add Paneer Wrap to cart' });
        expect(btn).toBeDisabled();
        expect(btn).toHaveTextContent('Sold out');
        expect(screen.getByTitle('Non-vegetarian')).toBeInTheDocument();
    });
});
