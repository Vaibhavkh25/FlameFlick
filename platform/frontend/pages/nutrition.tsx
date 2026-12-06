// FlameFlick — nutrition summary built from paid orders
import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import NutritionChart from '../components/NutritionChart';
import { useAuth } from '../contexts/AuthContext';
import { useCatalog } from '../hooks/useCatalog';
import { api } from '../lib/api';
import { readDemoOrders } from '../lib/localOrders';

interface Day {
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function NutritionPage() {
    const { liveMode } = useAuth();
    const { menu } = useCatalog();
    const [days, setDays] = useState<Day[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (liveMode) {
            api<Day[]>('/nutrition/me/weekly')
                .then(setDays)
                .catch((e) => {
                    setError(e?.message ?? 'Could not load nutrition');
                    setDays([]);
                });
            return;
        }
        // Offline demo: derive from this kiosk's demo orders + the catalogue's macros.
        const week: Day[] = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            week.push({ date: isoDay(d), calories: 0, protein: 0, carbs: 0, fat: 0 });
        }
        for (const order of readDemoOrders()) {
            if (order.orderStatus === 'CANCELLED') continue;
            const day = week.find((w) => w.date === isoDay(new Date(order.createdAt)));
            if (!day) continue;
            for (const line of order.lines) {
                const item = menu.find((m) => m.name === line.name);
                if (!item) continue;
                day.calories += item.calories * line.quantity;
                day.protein += Math.round(item.proteinG * line.quantity);
                day.carbs += Math.round(item.carbsG * line.quantity);
                day.fat += Math.round(item.fatG * line.quantity);
            }
        }
        setDays(week);
    }, [liveMode, menu]);

    const total = days?.reduce((s, d) => s + d.calories, 0) ?? 0;

    return (
        <AppShell title="Nutrition" narrow>
            <h1 className="page-title">Nutrition</h1>
            <p className="page-lede">Approximate calories and macros from the last seven days of orders. Use it as a rough guide, not medical advice.</p>
            {error && (
                <div className="notice notice--error" role="alert" style={{ marginBottom: 14 }}>
                    {error}
                </div>
            )}
            {days === null ? (
                <div className="skeleton" style={{ height: 260 }} />
            ) : total === 0 ? (
                <div className="empty">
                    <div className="empty__glyph" aria-hidden>
                        🥗
                    </div>
                    <h2>Nothing logged this week</h2>
                    <p>Each paid order adds its dishes here automatically.</p>
                    <Link className="btn btn--primary" href="/">
                        Order something
                    </Link>
                </div>
            ) : (
                <NutritionChart data={days} />
            )}
        </AppShell>
    );
}
