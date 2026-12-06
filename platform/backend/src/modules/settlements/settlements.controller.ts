import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsDateString } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../../common/auth';
import { SettlementsService } from './settlements.service';

class RunSettlementDto {
    @IsDateString() periodStart!: string;
    @IsDateString() periodEnd!: string;
}

@Controller('settlements')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class SettlementsController {
    constructor(private settlementsService: SettlementsService) {}

    @Post('run')
    run(@Body() body: RunSettlementDto) {
        return this.settlementsService.runSettlements(body.periodStart, body.periodEnd);
    }

    @Get()
    all() {
        return this.settlementsService.getAllSettlements();
    }

    @Get('vendor/:vendorId')
    byVendor(@Param('vendorId') vendorId: string) {
        return this.settlementsService.getVendorSettlements(vendorId);
    }
}
