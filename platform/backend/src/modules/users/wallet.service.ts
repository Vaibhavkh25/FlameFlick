// FlameFlick Wallet — SIMULATED demo credits. No real money is stored or moved.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WalletTxType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const MAX_TOP_UP = 1000;
export const MAX_BALANCE = 5000;

type Tx = Prisma.TransactionClient;

@Injectable()
export class WalletService {
    constructor(private prisma: PrismaService) {}

    async summary(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { walletBalance: true } });
        if (!user) throw new NotFoundException('User not found');
        const transactions = await this.prisma.walletTransaction.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return {
            simulated: true,
            balance: Number(user.walletBalance),
            transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount), balance: Number(t.balance) })),
        };
    }

    async topUp(userId: string, amount: number) {
        if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_TOP_UP) {
            throw new BadRequestException(`Top-up must be between 1 and ${MAX_TOP_UP} demo credits`);
        }
        return this.prisma.$transaction(async (tx) => {
            const user = await tx.user.findUnique({ where: { id: userId } });
            if (!user) throw new NotFoundException('User not found');
            if (Number(user.walletBalance) + amount > MAX_BALANCE) {
                throw new BadRequestException(`Demo wallet balance is capped at ${MAX_BALANCE} credits`);
            }
            return this.credit(tx, userId, amount, 'TOP_UP', null, 'Demo credits added');
        });
    }

    /** Atomically debit; throws if the balance is insufficient. Must run inside a transaction. */
    async debit(tx: Tx, userId: string, amount: number, orderId: string | null, note: string) {
        const res = await tx.user.updateMany({
            where: { id: userId, walletBalance: { gte: amount } },
            data: { walletBalance: { decrement: amount } },
        });
        if (res.count === 0) throw new BadRequestException('Not enough demo credits in your FlameFlick Wallet');
        return this.record(tx, userId, -amount, 'PAYMENT', orderId, note);
    }

    async credit(tx: Tx, userId: string, amount: number, type: WalletTxType, orderId: string | null, note: string) {
        await tx.user.update({ where: { id: userId }, data: { walletBalance: { increment: amount } } });
        return this.record(tx, userId, amount, type, orderId, note);
    }

    private async record(tx: Tx, userId: string, amount: number, type: WalletTxType, orderId: string | null, note: string) {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { walletBalance: true } });
        const entry = await tx.walletTransaction.create({
            data: { userId, type, amount, balance: user.walletBalance, orderId, note },
        });
        return { balance: Number(user.walletBalance), transaction: { ...entry, amount: Number(entry.amount), balance: Number(entry.balance) } };
    }
}
