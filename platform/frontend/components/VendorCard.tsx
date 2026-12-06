import Link from 'next/link';
import type { Vendor } from '../lib/catalog';
import { formatMoney } from '../lib/config';

export default function VendorCard({ vendor }: { vendor: Vendor }) {
    return (
        <Link href={`/vendor/${vendor.id}`} className="vendor-card" aria-label={`${vendor.name}, ${vendor.cuisine.join(', ')}`}>
            <div className="vendor-card__media">
                <img src={vendor.image} alt="" loading="lazy" />
                {vendor.offer && <span className="vendor-card__offer">{vendor.offer}</span>}
                {!vendor.isOpen && <span className="vendor-card__closed">Closed now</span>}
            </div>
            <div className="vendor-card__body">
                <div className="vendor-card__row">
                    <h3 className="vendor-card__name">{vendor.name}</h3>
                    <span className="rating" aria-label={`Rated ${vendor.rating} out of 5`}>
                        ★ {vendor.rating.toFixed(1)}
                    </span>
                </div>
                <p className="vendor-card__cuisine">{vendor.cuisine.join(', ')}</p>
                <div className="vendor-card__facts">
                    <span className="fact">{vendor.location}</span>
                    <span className="fact">Ready in {vendor.prepTime}</span>
                    <span className="fact">About {formatMoney(vendor.avgPrice)} each</span>
                </div>
            </div>
        </Link>
    );
}
