// FlameFlick — Payments service
// * DEMO_WALLET: debits simulated demo credits atomically and confirms the order.
// * RAZORPAY:    creates a Razorpay order server-side and verifies the HMAC signature
//                before marking the order paid. Disabled unless keys are configured.
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Order, PaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/auth';
import { serializeOrder } from '../../common/serialize';
import { WalletService } from '../users/wallet.service';
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId, verifyRazorpaySignature } from './razorpay.client';
import { RazorpayVerifyDto } from './payments.dto';

const CURRENCY = process.env.PAYMENT_CURRENCY || 'INR';

@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);

    constructor(
        private prisma: PrismaService,
        private wallet: WalletService,
    ) {}

    config() {
        return {
            currency: CURRENCY,
            demoWallet: { enabled: true, simulated: true },
            razorpay: { enabled: razorpayConfigured(), keyId: razorpayKeyId(), testMode: (razorpayKeyId() || '').startsWith('rzp_test_') },
        };
    }

    private async payableOrder(tx: Prisma.TransactionClient | PrismaService, user: AuthUser, orderId: string): Promise<Order> {
        const order = await tx.order.findUnique({ where: { id: orderId } });
        if (!order) throw new NotFoundException('Order not found');
        if (order.userId !== user.id) throw new ForbiddenException('Not your order');
        if (order.paymentStatus === 'PAID') throw new BadRequestException('This order is already paid');
        if (order.orderStatus !== 'PLACED') throw new BadRequestException(`Order is ${order.orderStatus.toLowerCase()} and cannot be paid`);
        return order;
    }

    /** Mark paid, confirm the order and log nutrition — inside the caller's transaction. */
    private async markPaid(tx: Prisma.TransactionClient, order: Order, method: PaymentMethod, ref: string) {
        const updated = await tx.order.update({
            where: { id: order.id },
            data: { paymentStatus: 'PAID', paymentMethod: method, paymentRef: ref, orderStatus: 'CONFIRMED' },
            include: { items: { include: { menuItem: true } } },
        });
        await tx.foodLog.createMany({
            data: updated.items.map((i) => ({
                userId: order.userId,
                menuItemId: i.menuItemId,
                quantity: i.quantity,
                calories: i.menuItem.calories * i.quantity,
                proteinG: i.menuItem.proteinG.mul(i.quantity),
                carbsG: i.menuItem.carbsG.mul(i.quantity),
                fatG: i.menuItem.fatG.mul(i.quantity),
            })),
        });
        this.logger.log(`Order ${order.id} paid via ${method}`);
        return serializeOrder(updated);
    }

    async payWithDemoWallet(user: AuthUser, orderId: string) {
        return this.prisma.$transaction(async (tx) => {
            const order = await this.payableOrder(tx, user, orderId);
            const debit = await this.wallet.debit(tx, user.id, Number(order.totalAmount), order.id, `Order ${order.id.slice(0, 8)}`);
            const paid = await this.markPaid(tx, order, 'DEMO_WALLET', `DEMO-${debit.transaction.id}`);
            return { simulated: true, order: paid, walletBalance: debit.balance };
        });
    }

    async createRazorpayOrder(user: AuthUser, orderId: string) {
        if (!razorpayConfigured()) throw new ServiceUnavailableException('Razorpay is not configured on this server. Use the demo wallet.');
        const order = await this.payableOrder(this.prisma, user, orderId);
        const amountMinor = Math.round(Number(order.totalAmount) * 100);
        let rzp;
        try {
            rzp = await createRazorpayOrder(amountMinor, CURRENCY, `ff_${order.id.slice(0, 30)}`);
        } catch (err) {
            this.logger.error(`Razorpay order creation failed: ${(err as Error).message}`);
            throw new ServiceUnavailableException('Could not start the payment. Try again or use the demo wallet.');
        }
        await this.prisma.order.update({ where: { id: order.id }, data: { paymentMethod: 'RAZORPAY', paymentRef: rzp.id, paymentStatus: 'PENDING' } });
        return { keyId: razorpayKeyId(), razorpayOrderId: rzp.id, amount: rzp.amount, currency: rzp.currency, orderId: order.id };
    }

    async verifyRazorpay(user: AuthUser, body: RazorpayVerifyDto) {
        if (!razorpayConfigured()) throw new ServiceUnavailableException('Razorpay is not configured on this server.');
        return this.prisma.$transaction(async (tx) => {
            const order = await this.payableOrder(tx, user, body.orderId);
            if (order.paymentRef !== body.razorpay_order_id) throw new BadRequestException('Payment does not belong to this order');
            if (!verifyRazorpaySignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature, process.env.RAZORPAY_KEY_SECRET!)) {
                await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'FAILED' } });
                throw new BadRequestException('Payment signature could not be verified');
            }
            const paid = await this.markPaid(tx, order, 'RAZORPAY', body.razorpay_payment_id);
            return { simulated: false, order: paid };
        });
    }

    async markFailed(user: AuthUser, orderId: string, reason?: string) {
        const order = await this.payableOrder(this.prisma, user, orderId);
        const updated = await this.prisma.order.update({
            where: { id: order.id },
            data: { paymentStatus: 'FAILED', metadata: { ...((order.metadata as object) ?? {}), lastPaymentError: reason ?? 'cancelled' } },
        });
        return serializeOrder(updated);
    }
}
