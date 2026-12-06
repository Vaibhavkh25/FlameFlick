import { render, screen } from '@testing-library/react';
import NutritionChart from '../components/NutritionChart';

const data = [
    { date: '2026-01-01', calories: 400, protein: 20, carbs: 50, fat: 10 },
    { date: '2026-01-02', calories: 800, protein: 31, carbs: 90, fat: 25 },
];

describe('NutritionChart', () => {
    it('renders one bar per day scaled to the busiest day', () => {
        const { container } = render(<NutritionChart data={data} />);
        expect(screen.getByTestId('nutrition-chart')).toBeInTheDocument();
        const bars = container.querySelectorAll<HTMLElement>('.bar-chart__bar');
        expect(bars).toHaveLength(2);
        expect(bars[0].style.width).toBe('50%');
        expect(bars[1].style.width).toBe('100%');
        expect(screen.getByText('800 kcal')).toBeInTheDocument();
    });

    it('shows the latest day macros', () => {
        render(<NutritionChart data={data} />);
        expect(screen.getByText('31g')).toBeInTheDocument();
        expect(screen.getByText('90g')).toBeInTheDocument();
    });
});
