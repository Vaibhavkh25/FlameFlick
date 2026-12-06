// FlameFlick — Settlements: vendor payout = paid sales − commission (per-vendor %), per period.
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Settlement } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { computeCommission } from '../../utils/commission';

const serialize = (s: Settlement & { vendor?: { name: string } }) => ({
    ...s,
    totalSales: Number(s.totalSales),
    commission: Number(s.commission),
    payoutAmount: Number(s.payoutAmount),
});

@Injectable()
export class SettlementsService {
    private readonly logger = new Logger(SettlementsService.name);

    constructor(private prisma: PrismaService) {}

    /** Idempotent: a vendor/period pair that already has a settlement is skipped. */
    async runSettlements(periodStart: string, periodEnd: string) {
        const start = new Date(`${periodStart.slice(0, 10)}T00:00:00.000Z`);
        const end = new Date(`${periodEnd.slice(0, 10)}T23:59:59.999Z`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
            throw new BadRequestException('periodStart must be on or before periodEnd');
        }
        const periodStartDate = new Date(periodStart.slice(0, 10));
        const periodEndDate = new Date(periodEnd.slice(0, 10));

        const vendors = await this.prisma.vendor.findMany({ where: { status: 'ACTIVE' } });
        const created: ReturnType<typeof serialize>[] = [];
        let skipped = 0;

        for (const vendor of vendors) {
            const existing = await this.prisma.settlement.findUnique({
                where: { vendorId_periodStart_periodEnd: { vendorId: vendor.id, periodStart: periodStartDate, periodEnd: periodEndDate } },
            });
            if (existing) {
                skipped++;
                continue;
            }
            const items = await this.prisma.orderItem.findMany({
                where: { vendorId: vendor.id, order: { paymentStatus: 'PAID', createdAt: { gte: start, lte: end } } },
            });
            const totalSales = Math.round(items.reduce((s, i) => s + Number(i.itemPrice) * i.quantity, 0) * 100) / 100;
            if (totalSales === 0) continue;
            const commission = computeCommission(totalSales, Number(vendor.commissionPercent));
            const payoutAmount = Math.round((totalSales - commission) * 100) / 100;
            const settlement = await this.prisma.settlement.create({
                data: { vendorId: vendor.id, periodStart: periodStartDate, periodEnd: periodEndDate, totalSales, commission, payoutAmount },
            });
            this.logger.log(`Settlement ${vendor.name}: sales ${totalSales}, commission ${commission}, payout ${payoutAmount}`);
            created.push(serialize(settlement));
        }
        return { settlementsCreated: created.length, skippedExisting: skipped, settlements: created };
    }

    async getVendorSettlements(vendorId: string) {
        return (await this.prisma.settlement.findMany({ where: { vendorId }, orderBy: { periodEnd: 'desc' } })).map(serialize);
    }

    async getAllSettlements() {
        return (
            await this.prisma.settlement.findMany({ include: { vendor: { select: { name: true } } }, orderBy: { periodEnd: 'desc' }, take: 200 })
        ).map(serialize);
    }
}
