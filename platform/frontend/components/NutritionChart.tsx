// FlameFlick — simple weekly calories bar chart (no chart library needed)
interface Day {
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
}

export default function NutritionChart({ data }: { data: Day[] }) {
    const max = Math.max(...data.map((d) => d.calories), 1);
    const latest = data[data.length - 1];
    return (
        <div className="panel" data-testid="nutrition-chart">
            <h3 className="panel__title">Weekly nutrition</h3>
            <div className="bar-chart">
                {data.map((d) => (
                    <div key={d.date} className="bar-chart__row">
                        <span className="bar-chart__label">{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</span>
                        <span className="bar-chart__bar" style={{ width: `${(d.calories / max) * 100}%` }} />
                        <span style={{ textAlign: 'right' }}>{d.calories} kcal</span>
                    </div>
                ))}
            </div>
            {latest && (
                <div className="macros" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 0 }}>
                    <div className="macro">
                        <div className="macro__val">{latest.protein}g</div>
                        <div className="macro__unit">Protein</div>
                    </div>
                    <div className="macro">
                        <div className="macro__val">{latest.carbs}g</div>
                        <div className="macro__unit">Carbs</div>
                    </div>
                    <div className="macro">
                        <div className="macro__val">{latest.fat}g</div>
                        <div className="macro__unit">Fat</div>
                    </div>
                </div>
            )}
        </div>
    );
}
