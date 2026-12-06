// FlameFlick — catalogue types + bundled fictional sample data (used offline and as a fallback).
import raw from '../data/catalog.json';

export interface Category {
    id: string;
    emoji: string;
    label: string;
}

export interface Vendor {
    id: string;
    name: string;
    outletCode: string;
    location: string;
    image: string;
    rating: number;
    ratingCount: string;
    cuisine: string[];
    avgPrice: number;
    prepTime: string;
    isOpen: boolean;
    offer: string | null;
}

export interface MenuItem {
    id: string;
    vendorId: string;
    name: string;
    description: string;
    image: string;
    price: number;
    isVeg: boolean;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    category: string;
    isAvailable: boolean;
    isBestseller: boolean;
}

export const categories: Category[] = raw.categories;
export const sampleVendors: Vendor[] = raw.vendors as Vendor[];
export const sampleMenu: MenuItem[] = raw.menuItems as MenuItem[];

/** Map an API vendor row (imageUrl, Decimal→number already) onto the UI shape. */
export function vendorFromApi(v: any): Vendor {
    return {
        id: v.id,
        name: v.name,
        outletCode: v.outletCode,
        location: v.location ?? '',
        image: v.imageUrl ?? v.image ?? '',
        rating: Number(v.rating ?? 0),
        ratingCount: v.ratingCount ?? '',
        cuisine: v.cuisine ?? [],
        avgPrice: v.avgPrice ?? 0,
        prepTime: v.prepTime ?? '',
        isOpen: v.isOpen ?? true,
        offer: v.offer ?? null,
    };
}

export function menuItemFromApi(m: any): MenuItem {
    return {
        id: m.id,
        vendorId: m.vendorId,
        name: m.name,
        description: m.description ?? '',
        image: m.imageUrl ?? m.image ?? '',
        price: Number(m.price),
        isVeg: !!m.isVeg,
        calories: m.calories ?? 0,
        proteinG: Number(m.proteinG ?? 0),
        carbsG: Number(m.carbsG ?? 0),
        fatG: Number(m.fatG ?? 0),
        category: m.category ?? 'snacks',
        isAvailable: m.isAvailable ?? true,
        isBestseller: !!m.isBestseller,
    };
}
