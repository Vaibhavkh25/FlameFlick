import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, VendorStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/auth';
import { serializeMenuItem, serializeOrder, serializeVendor } from '../../common/serialize';
import { canTransition } from '../../utils/order-status';

@Injectable()
export class VendorsService {
    constructor(private prisma: PrismaService) {}

    async findAll() {
        const vendors = await this.prisma.vendor.findMany({
            where: { status: 'ACTIVE' },
            include: { _count: { select: { menuItems: true } } },
            orderBy: { name: 'asc' },
        });
        return vendors.map(serializeVendor);
    }

    /** Public view: only approved (ACTIVE) outlets exist for customers. */
    async findById(id: string) {
        const vendor = await this.prisma.vendor.findFirst({
            where: { id, status: 'ACTIVE' },
            include: { menuItems: { where: { isAvailable: true }, orderBy: { name: 'asc' } } },
        });
        if (!vendor) throw new NotFoundException('Vendor not found');
        return { ...serializeVendor(vendor), menuItems: vendor.menuItems.map(serializeMenuItem) };
    }

    async getVendorMenu(vendorId: string) {
        const items = await this.prisma.menuItem.findMany({ where: { vendorId, isAvailable: true, vendor: { status: 'ACTIVE' } }, orderBy: { name: 'asc' } });
        return items.map(serializeMenuItem);
    }

    /** Staff view (the outlet's vendor or an admin): any status, all menu items. */
    async findForStaff(id: string) {
        const vendor = await this.prisma.vendor.findUnique({
            where: { id },
            include: { menuItems: { orderBy: [{ category: 'asc' }, { name: 'asc' }] } },
        });
        if (!vendor) throw new NotFoundException('Vendor not found');
        return { ...serializeVendor(vendor), menuItems: vendor.menuItems.map(serializeMenuItem) };
    }

    async findAllForAdmin() {
        const vendors = await this.prisma.vendor.findMany({
            include: {
                _count: { select: { menuItems: true } },
                staff: { select: { fullName: true, email: true, phone: true } },
            },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        });
        return vendors.map(serializeVendor);
    }

    async update(id: string, data: { isOpen?: boolean; name?: string; location?: string; cuisine?: string[]; prepTime?: string; offer?: string; imageUrl?: string }) {
        const current = await this.prisma.vendor.findUnique({ where: { id } });
        if (!current) throw new NotFoundException('Vendor not found');
        if (data.isOpen && current.status !== 'ACTIVE') {
            throw new BadRequestException('This outlet can open for orders once an admin has approved it');
        }
        const vendor = await this.prisma.vendor.update({
            where: { id },
            data: {
                ...data,
                ...(data.name !== undefined ? { name: data.name.trim() } : {}),
                ...(data.location !== undefined ? { location: data.location.trim() || null } : {}),
                ...(data.cuisine !== undefined ? { cuisine: data.cuisine.map((c) => c.trim()).filter(Boolean) } : {}),
            },
        });
        return serializeVendor(vendor);
    }

    /** Admin approval. Anything other than ACTIVE also closes the outlet. */
    async setStatus(id: string, status: VendorStatus) {
        const exists = await this.prisma.vendor.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw new NotFoundException('Vendor not found');
        const vendor = await this.prisma.vendor.update({
            where: { id },
            data: { status, ...(status === 'ACTIVE' ? {} : { isOpen: false }) },
        });
        return serializeVendor(vendor);
    }

    /** Paid/active orders that contain at least one item from this vendor (only this vendor's lines). */
    async getVendorOrders(vendorId: string) {
        const orders = await this.prisma.order.findMany({
            where: { items: { some: { vendorId } }, paymentStatus: 'PAID' },
            include: { items: { where: { vendorId }, include: { menuItem: { select: { name: true, isVeg: true } } } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return orders.map(serializeOrder);
    }

    async updateOrderStatus(user: AuthUser, orderId: string, status: OrderStatus) {
        const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { items: { select: { vendorId: true } } } });
        if (!order) throw new NotFoundException('Order not found');
        if (user.role === 'VENDOR' && !order.items.some((i) => i.vendorId === user.vendorId)) {
            throw new ForbiddenException('This order has no items from your outlet');
        }
        if (!canTransition(order.orderStatus, status)) {
            throw new BadRequestException(`Cannot move an order from ${order.orderStatus} to ${status}`);
        }
        const updated = await this.prisma.order.update({ where: { id: orderId }, data: { orderStatus: status } });
        return serializeOrder(updated);
    }
}
