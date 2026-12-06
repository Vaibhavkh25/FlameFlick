import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { serializeMenuItem } from '../../common/serialize';
import { CreateMenuItemDto, UpdateMenuItemDto } from './menu.dto';

@Injectable()
export class MenuService {
    constructor(private prisma: PrismaService) {}

    async findAll(vendorId?: string, category?: string) {
        const items = await this.prisma.menuItem.findMany({
            where: { isAvailable: true, vendor: { status: 'ACTIVE' }, ...(vendorId ? { vendorId } : {}), ...(category && category !== 'all' ? { category } : {}) },
            include: { vendor: { select: { name: true, outletCode: true } } },
            orderBy: { name: 'asc' },
        });
        return items.map(serializeMenuItem);
    }

    /** Public view: items of approved outlets only. */
    async findById(id: string) {
        const item = await this.prisma.menuItem.findFirst({ where: { id, vendor: { status: 'ACTIVE' } }, include: { vendor: { select: { name: true, location: true } } } });
        return item ? serializeMenuItem(item) : null;
    }

    /** Ownership lookup for edits, whatever the outlet's status. */
    findVendorIdOf(id: string) {
        return this.prisma.menuItem.findUnique({ where: { id }, select: { vendorId: true } });
    }

    async create(data: CreateMenuItemDto) {
        return serializeMenuItem(await this.prisma.menuItem.create({ data }));
    }

    async update(id: string, data: UpdateMenuItemDto) {
        const { vendorId: _ignored, ...rest } = data; // items cannot be moved between vendors
        return serializeMenuItem(await this.prisma.menuItem.update({ where: { id }, data: rest }));
    }

    /** Top N items by quantity sold (paid orders) in the last `days` days. */
    async topSellingItems(days = 7, limit = 5) {
        const since = new Date();
        since.setDate(since.getDate() - days);
        const top = await this.prisma.orderItem.groupBy({
            by: ['menuItemId'],
            _sum: { quantity: true },
            where: { order: { createdAt: { gte: since }, paymentStatus: 'PAID' } },
            orderBy: { _sum: { quantity: 'desc' } },
            take: limit,
        });
        const items = await this.prisma.menuItem.findMany({
            where: { id: { in: top.map((t) => t.menuItemId) } },
            include: { vendor: { select: { name: true } } },
        });
        return top
            .map((t) => {
                const item = items.find((i) => i.id === t.menuItemId);
                return item ? { ...serializeMenuItem(item), totalSold: t._sum.quantity ?? 0 } : null;
            })
            .filter(Boolean);
    }
}
