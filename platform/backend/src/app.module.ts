// FlameFlick — root application module
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { throttlerOptions } from './common/rate-limit';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { VendorsModule } from './modules/vendors/vendors.module';
import { MenuModule } from './modules/menu/menu.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PickupModule } from './modules/pickup/pickup.module';
import { SettlementsModule } from './modules/settlements/settlements.module';
import { NutritionModule } from './modules/nutrition/nutrition.module';
import { HealthModule } from './modules/health/health.module';
import { CronModule } from './cron/cron.module';

@Module({
    imports: [
        ScheduleModule.forRoot(),
        ThrottlerModule.forRoot(throttlerOptions()),
        PrismaModule,
        AuthModule,
        UsersModule,
        VendorsModule,
        MenuModule,
        OrdersModule,
        PaymentsModule,
        PickupModule,
        SettlementsModule,
        NutritionModule,
        HealthModule,
        CronModule,
    ],
})
export class AppModule {}
