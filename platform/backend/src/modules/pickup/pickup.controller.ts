// FlameFlick — Pickup verification (vendor scans the customer's QR / types the code)
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IsString, Matches, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/auth';
import { PickupService } from './pickup.service';

class ScanPickupDto {
    @IsString()
    @MaxLength(64)
    orderId!: string;

    @Matches(/^\d{6}$/, { message: 'pickupCode must be 6 digits' })
    pickupCode!: string;
}

@Controller('pickup')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('VENDOR', 'ADMIN')
export class PickupController {
    constructor(private pickupService: PickupService) {}

    @Post('scan')
    @HttpCode(200)
    scan(@CurrentUser() user: AuthUser, @Body() body: ScanPickupDto) {
        return this.pickupService.scanPickup(user, body.orderId, body.pickupCode);
    }
}
