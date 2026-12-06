// FlameFlick — database seed (fictional sample vendors, menu and demo accounts).
// Run: npx prisma db seed   (wipes existing data first — development only!)
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import catalog from './catalog.json';

const prisma = new PrismaClient();

// Demo-only credentials. Override with SEED_DEMO_PASSWORD; never reuse in production.
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'flameflick-demo';
const DEMO_CREDITS = 500;

async function main() {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
        throw new Error('Refusing to wipe and seed a production database (set ALLOW_PRODUCTION_SEED=true to override).');
    }
    console.log('Seeding FlameFlick database…');

    await prisma.$transaction([
        prisma.walletTransaction.deleteMany(),
        prisma.foodLog.deleteMany(),
        prisma.orderItem.deleteMany(),
        prisma.order.deleteMany(),
        prisma.settlement.deleteMany(),
        prisma.user.deleteMany(),
        prisma.menuItem.deleteMany(),
        prisma.vendor.deleteMany(),
    ]);

    for (const v of catalog.vendors) {
        await prisma.vendor.create({
            data: {
                id: v.id,
                name: v.name,
                outletCode: v.outletCode,
                location: v.location,
                imageUrl: v.image,
                cuisine: v.cuisine,
                rating: v.rating,
                ratingCount: v.ratingCount,
                avgPrice: v.avgPrice,
                prepTime: v.prepTime,
                offer: v.offer,
                isOpen: v.isOpen,
                commissionPercent: v.commissionPercent,
            },
        });
    }
    console.log(`  ✓ ${catalog.vendors.length} vendors`);

    await prisma.menuItem.createMany({
        data: catalog.menuItems.map((m) => ({
            id: m.id,
            vendorId: m.vendorId,
            name: m.name,
            description: m.description,
            imageUrl: m.image,
            category: m.category,
            price: m.price,
            isVeg: m.isVeg,
            isBestseller: m.isBestseller,
            calories: m.calories,
            proteinG: m.proteinG,
            carbsG: m.carbsG,
            fatG: m.fatG,
            isAvailable: m.isAvailable,
        })),
    });
    console.log(`  ✓ ${catalog.menuItems.length} menu items`);

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const users = [
        { fullName: 'Demo Customer', email: 'customer@flameflick.test', role: 'CUSTOMER' as const, vendorId: null },
        { fullName: 'Campus Café Staff', email: 'vendor@flameflick.test', role: 'VENDOR' as const, vendorId: 'campus-cafe' },
        { fullName: 'Platform Admin', email: 'admin@flameflick.test', role: 'ADMIN' as const, vendorId: null },
    ];
    for (const u of users) {
        const user = await prisma.user.create({ data: { ...u, passwordHash, walletBalance: DEMO_CREDITS } });
        await prisma.walletTransaction.create({
            data: { userId: user.id, type: 'BONUS', amount: DEMO_CREDITS, balance: DEMO_CREDITS, note: 'Welcome demo credits' },
        });
    }
    console.log(`  ✓ ${users.length} demo accounts (password from SEED_DEMO_PASSWORD or the documented default)`);
    users.forEach((u) => console.log(`      ${u.role.padEnd(8)} ${u.email}`));
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
