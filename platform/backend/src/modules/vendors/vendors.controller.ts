// FlameFlick — Vendor endpoints (public catalogue + vendor/admin order management)
import { Body, Controller, ForbiddenException, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/auth';
import { VendorsService } from './vendors.service';

const STAFF_STATUSES = ['CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'] as const;
type StaffStatus = (typeof STAFF_STATUSES)[number];

class UpdateOrderStatusDto {
    @IsIn(STAFF_STATUSES as unknown as string[])
    status!: StaffStatus;
}

class UpdateVendorDto {
    @IsOptional()
    @IsBoolean()
    isOpen?: boolean;

    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name?: string;

    @IsOptional()
    @IsString()
    @MaxLength(120)
    location?: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(6)
    @IsString({ each: true })
    @MaxLength(30, { each: true })
    cuisine?: string[];

    @IsOptional()
    @IsString()
    @MaxLength(30)
    prepTime?: string;

    @IsOptional()
    @IsString()
    @MaxLength(60)
    offer?: string;

    @IsOptional()
    @IsUrl()
    imageUrl?: string;
}

const ADMIN_STATUSES = ['ACTIVE', 'SUSPENDED', 'INACTIVE'] as const;
class UpdateVendorStatusDto {
    @IsIn(ADMIN_STATUSES as unknown as string[])
    status!: (typeof ADMIN_STATUSES)[number];
}

function assertVendorAccess(user: AuthUser, vendorId: string) {
    if (user.role === 'ADMIN') return;
    if (user.role === 'VENDOR' && user.vendorId === vendorId) return;
    throw new ForbiddenException('You can only manage your own outlet');
}

@Controller('vendors')
export class VendorsController {
    constructor(private vendorsService: VendorsService) {}

    @Get()
    findAll() {
        return this.vendorsService.findAll();
    }

    /** The signed-in vendor's own outlet, in any status, with every menu item (including hidden ones). */
    @Get('mine')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR')
    mine(@CurrentUser() user: AuthUser) {
        if (!user.vendorId) throw new ForbiddenException('This account is not linked to an outlet');
        return this.vendorsService.findForStaff(user.vendorId);
    }

    /** Every outlet in any status, for approvals. */
    @Get('admin/all')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN')
    adminAll() {
        return this.vendorsService.findAllForAdmin();
    }

    @Get('admin/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN')
    adminOne(@Param('id') id: string) {
        return this.vendorsService.findForStaff(id);
    }

    @Patch(':id/status')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN')
    setStatus(@Param('id') id: string, @Body() body: UpdateVendorStatusDto) {
        return this.vendorsService.setStatus(id, body.status);
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.vendorsService.findById(id);
    }

    @Get(':id/menu')
    getMenu(@Param('id') id: string) {
        return this.vendorsService.getVendorMenu(id);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR', 'ADMIN')
    update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateVendorDto) {
        assertVendorAccess(user, id);
        return this.vendorsService.update(id, body);
    }

    @Get(':id/orders')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR', 'ADMIN')
    getOrders(@CurrentUser() user: AuthUser, @Param('id') id: string) {
        assertVendorAccess(user, id);
        return this.vendorsService.getVendorOrders(id);
    }

    @Patch('orders/:orderId/status')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR', 'ADMIN')
    updateOrderStatus(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string, @Body() body: UpdateOrderStatusDto) {
        return this.vendorsService.updateOrderStatus(user, orderId, body.status);
    }
}
