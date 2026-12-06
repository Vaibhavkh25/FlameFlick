// FlameFlick — nightly settlement job (runs inside the long-lived API process).
// Disable with SETTLEMENT_CRON=off, e.g. when several API replicas run (avoid duplicate work;
// settlements are idempotent per vendor/period anyway).
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SettlementsService } from '../modules/settlements/settlements.service';

@Injectable()
export class SettlementCronService {
    private readonly logger = new Logger(SettlementCronService.name);

    constructor(private settlements: SettlementsService) {}

    @Cron(CronExpression.EVERY_DAY_AT_1AM)
    async handleDailySettlement() {
        if (process.env.SETTLEMENT_CRON === 'off') return;
        const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
        try {
            const result = await this.settlements.runSettlements(yesterday, yesterday);
            this.logger.log(`Daily settlement for ${yesterday}: ${result.settlementsCreated} created, ${result.skippedExisting} already existed`);
        } catch (err) {
            this.logger.error(`Daily settlement failed: ${(err as Error).message}`);
        }
    }
}
