// FlameFlick — Pickup service. QR content format: "<orderId>|<pickupCode>"
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/auth';

@Injectable()
export class PickupService {
    constructor(private prisma: PrismaService) {}

    async scanPickup(user: AuthUser, orderId: string, pickupCode: string) {
        const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { items: { select: { vendorId: true } } } });
        if (!order) throw new NotFoundException('Order not found');
        if (user.role === 'VENDOR' && !order.items.some((i) => i.vendorId === user.vendorId)) {
            throw new ForbiddenException('This order has no items from your outlet');
        }
        const a = Buffer.from(order.pickupCode);
        const b = Buffer.from(pickupCode);
        if (a.length !== b.length || !timingSafeEqual(a, b)) throw new BadRequestException('Invalid pickup code');
        if (order.orderStatus === 'COMPLETED') throw new BadRequestException('Order already picked up');
        if (order.orderStatus !== 'READY') throw new BadRequestException(`Order is not ready for pickup (status: ${order.orderStatus})`);

        const updated = await this.prisma.order.update({ where: { id: orderId }, data: { orderStatus: 'COMPLETED' } });
        return { success: true, orderId: updated.id, orderStatus: updated.orderStatus, message: 'Pickup confirmed. Order completed.' };
    }
}
