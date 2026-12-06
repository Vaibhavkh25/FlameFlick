import { Module } from '@nestjs/common';
import { SettlementsModule } from '../modules/settlements/settlements.module';
import { SettlementCronService } from './settlement-cron.service';

@Module({
    imports: [SettlementsModule],
    providers: [SettlementCronService],
})
export class CronModule {}
