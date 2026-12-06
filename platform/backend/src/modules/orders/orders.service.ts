// FlameFlick — Orders service
// Validates the cart against the database, prices it server-side, splits it per
// vendor (commission + promo share) and generates a pickup code.
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/auth';
import { serializeOrder } from '../../common/serialize';
import { allocatePromoDiscount, computeCommission } from '../../utils/commission';
import { computeTotals } from '../../utils/pricing';
import { canTransition } from '../../utils/order-status';
import { WalletService } from '../users/wallet.service';
import { CartLineDto, CreateOrderDto, MAX_QTY_PER_ITEM } from './orders.dto';

const ORDER_INCLUDE = { items: { include: { menuItem: true, vendor: { select: { id: true, name: true, location: true } } } } } as const;

/** Merge duplicate lines (same item twice) and re-check the per-item limit. */
export function normalizeCart(items: CartLineDto[]): CartLineDto[] {
    const merged = new Map<string, number>();
    for (const { menuItemId, quantity } of items) merged.set(menuItemId, (merged.get(menuItemId) ?? 0) + quantity);
    return [...merged.entries()].map(([menuItemId, quantity]) => {
        if (quantity > MAX_QTY_PER_ITEM) throw new BadRequestException(`At most ${MAX_QTY_PER_ITEM} of one item per order`);
        return { menuItemId, quantity };
    });
}

export function generatePickupCode(): string {
    return randomInt(100000, 1000000).toString();
}

@Injectable()
export class OrdersService {
    constructor(
        private prisma: PrismaService,
        private wallet: WalletService,
    ) {}

    private async priceCart(dto: CreateOrderDto) {
        const lines = normalizeCart(dto.items);
        const menuItems = await this.prisma.menuItem.findMany({
            where: { id: { in: lines.map((l) => l.menuItemId) } },
            include: { vendor: true },
        });
        const priced = lines.map((line) => {
            const mi = menuItems.find((m) => m.id === line.menuItemId);
            if (!mi) throw new BadRequestException(`Menu item ${line.menuItemId} does not exist`);
            if (!mi.isAvailable) throw new BadRequestException(`${mi.name} is currently unavailable`);
            if (mi.vendor.status !== 'ACTIVE' || !mi.vendor.isOpen) throw new BadRequestException(`${mi.vendor.name} is not taking orders right now`);
            return { ...line, menuItem: mi, price: Number(mi.price) };
        });
        const totals = computeTotals(priced, dto.promoCode);
        if (dto.promoCode && totals.promoError) throw new BadRequestException(totals.promoError);
        return { priced, totals };
    }

    async quote(dto: CreateOrderDto) {
        const { priced, totals } = await this.priceCart(dto);
        return { ...totals, lines: priced.map((p) => ({ menuItemId: p.menuItemId, name: p.menuItem.name, quantity: p.quantity, price: p.price })) };
    }

    async createOrder(userId: string, dto: CreateOrderDto) {
        const { priced, totals } = await this.priceCart(dto);

        const vendorSubtotals: Record<string, number> = {};
        for (const p of priced) vendorSubtotals[p.menuItem.vendorId] = (vendorSubtotals[p.menuItem.vendorId] ?? 0) + p.price * p.quantity;
        const promoAllocation = totals.discount > 0 ? allocatePromoDiscount(vendorSubtotals, totals.discount) : {};
        const vendorSplits: Record<string, { subtotal: number; commission: number; promoShare: number }> = {};
        for (const p of priced) {
            const v = p.menuItem.vendor;
            vendorSplits[v.id] ??= {
                subtotal: vendorSubtotals[v.id],
                commission: computeCommission(vendorSubtotals[v.id], Number(v.commissionPercent)),
                promoShare: promoAllocation[v.id] ?? 0,
            };
        }

        const order = await this.prisma.order.create({
            data: {
                userId,
                subtotal: totals.subtotal,
                discount: totals.discount,
                platformFee: totals.platformFee,
                tax: totals.tax,
                totalAmount: totals.total,
                promoCode: totals.promoCode,
                pickupCode: generatePickupCode(),
                metadata: { vendorSplits, promoAllocation },
                items: {
                    create: priced.map((p) => ({ menuItemId: p.menuItemId, vendorId: p.menuItem.vendorId, quantity: p.quantity, itemPrice: p.price })),
                },
            },
            include: ORDER_INCLUDE,
        });

        return { order: serializeOrder(order), totals, qrContent: `${order.id}|${order.pickupCode}` };
    }

    async findByUser(userId: string) {
        const orders = await this.prisma.order.findMany({ where: { userId }, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, take: 50 });
        return orders.map(serializeOrder);
    }

    async findForUser(user: AuthUser, id: string) {
        const order = await this.prisma.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
        if (!order) throw new NotFoundException('Order not found');
        const isOwner = order.userId === user.id;
        const isVendorStaff = user.role === 'VENDOR' && order.items.some((i) => i.vendorId === user.vendorId);
        if (!isOwner && !isVendorStaff && user.role !== 'ADMIN') throw new ForbiddenException('Not your order');
        return serializeOrder(order);
    }

    async cancel(user: AuthUser, id: string) {
        return this.prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({ where: { id } });
            if (!order) throw new NotFoundException('Order not found');
            if (order.userId !== user.id && user.role !== 'ADMIN') throw new ForbiddenException('Not your order');
            if (!canTransition(order.orderStatus, 'CANCELLED')) {
                throw new BadRequestException(`Orders that are ${order.orderStatus.toLowerCase()} can no longer be cancelled`);
            }
            let paymentStatus = order.paymentStatus;
            if (order.paymentStatus === 'PAID') {
                if (order.paymentMethod !== 'DEMO_WALLET') {
                    throw new BadRequestException('Card/UPI payments must be refunded by staff from the payment dashboard');
                }
                await this.wallet.credit(tx, order.userId, Number(order.totalAmount), 'REFUND', order.id, 'Refund for cancelled order');
                paymentStatus = 'REFUNDED';
            }
            const updated = await tx.order.update({ where: { id }, data: { orderStatus: 'CANCELLED', paymentStatus } });
            return serializeOrder(updated);
        });
    }
}
