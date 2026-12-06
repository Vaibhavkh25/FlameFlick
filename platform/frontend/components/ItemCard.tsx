// FlameFlick — menu item card
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { MenuItem } from '../lib/catalog';
import { formatMoney } from '../lib/config';

interface ItemCardProps {
    item: MenuItem;
    onAdd?: (item: MenuItem) => void;
}

export default function ItemCard({ item, onAdd }: ItemCardProps) {
    const [added, setAdded] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>();
    useEffect(() => () => clearTimeout(timer.current), []);

    const handleAdd = () => {
        onAdd?.(item);
        setAdded(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setAdded(false), 1000);
    };

    return (
        <article className={`item-card${item.isAvailable ? '' : ' item-card--unavailable'}`}>
            <Link href={`/item/${item.id}`} className="item-card__media" aria-label={`${item.name} details`}>
                <img src={item.image} alt="" loading="lazy" />
                <span className={`veg-badge ${item.isVeg ? 'veg' : 'nonveg'}`} title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}>
                    <span className="dot" />
                </span>
                {item.isBestseller && <span className="bestseller">Bestseller</span>}
            </Link>
            <div className="item-card__body">
                <h3 className="item-card__name">{item.name}</h3>
                <p className="item-card__desc">{item.description}</p>
                <div className="macro-chips">
                    <span className="macro-chip">
                        <b>{item.calories}</b> kcal
                    </span>
                    <span className="macro-chip">
                        <b>{item.proteinG}g</b> protein
                    </span>
                </div>
                <div className="item-card__foot">
                    <span className="price">{formatMoney(item.price)}</span>
                    <button
                        type="button"
                        className={`add-btn${added ? ' add-btn--added' : ''}`}
                        onClick={handleAdd}
                        disabled={!item.isAvailable}
                        aria-label={`Add ${item.name} to cart`}
                    >
                        {!item.isAvailable ? 'Sold out' : added ? 'Added' : 'Add'}
                    </button>
                </div>
            </div>
        </article>
    );
}
