// FlameFlick — Users & wallet endpoints
import { Body, Controller, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/auth';
import { LIMITS } from '../../common/rate-limit';
import { UsersService } from './users.service';
import { MAX_TOP_UP, WalletService } from './wallet.service';

class TopUpDto {
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(1)
    @Max(MAX_TOP_UP)
    amount!: number;
}

class UpdateProfileDto {
    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    fullName?: string;

    @IsOptional()
    @Matches(/^([0-9+\-\s]{7,20})?$/, { message: 'phone must contain 7-20 digits' })
    phone?: string;
}

class ChangePasswordDto {
    @IsString()
    @MinLength(1)
    @MaxLength(128)
    currentPassword!: string;

    @IsString()
    @MinLength(8, { message: 'new password must be at least 8 characters' })
    @MaxLength(128)
    newPassword!: string;
}

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
    constructor(
        private usersService: UsersService,
        private wallet: WalletService,
    ) {}

    @Get('me')
    me(@CurrentUser() user: AuthUser) {
        return this.usersService.findPublic(user.id);
    }

    @Patch('me')
    updateMe(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) {
        return this.usersService.updateProfile(user.id, body);
    }

    @Post('me/password')
    @UseGuards(ThrottlerGuard)
    @Throttle(LIMITS.passwordChange)
    @HttpCode(200)
    changePassword(@CurrentUser() user: AuthUser, @Body() body: ChangePasswordDto) {
        return this.usersService.changePassword(user.id, body.currentPassword, body.newPassword);
    }

    @Get('me/wallet')
    myWallet(@CurrentUser() user: AuthUser) {
        return this.wallet.summary(user.id);
    }

    /** Adds SIMULATED demo credits. There is no payment involved. */
    @Post('me/wallet/top-up')
    topUp(@CurrentUser() user: AuthUser, @Body() body: TopUpDto) {
        return this.wallet.topUp(user.id, body.amount);
    }

    @Get()
    @Roles('ADMIN')
    findAll() {
        return this.usersService.findAll();
    }
}
