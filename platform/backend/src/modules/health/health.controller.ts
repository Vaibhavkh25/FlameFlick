import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { getPricingConfig } from '../../utils/pricing';
import { razorpayConfigured } from '../payments/razorpay.client';

@Controller('health')
export class HealthController {
    constructor(private prisma: PrismaService) {}

    /** GET /api/health — liveness + database connectivity + enabled payment modes. */
    @Get()
    async check() {
        try {
            await this.prisma.$queryRaw`SELECT 1`;
        } catch {
            throw new ServiceUnavailableException({ status: 'error', database: 'unreachable' });
        }
        return {
            status: 'ok',
            service: 'flameflick-api',
            database: 'ok',
            payments: { demoWallet: true, razorpay: razorpayConfigured() },
            pricing: getPricingConfig(),
            time: new Date().toISOString(),
        };
    }
}
