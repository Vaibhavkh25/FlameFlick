// FlameFlick — Auth controller
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { LIMITS } from '../../common/rate-limit';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto, RegisterVendorDto } from './auth.dto';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
    constructor(private authService: AuthService) {}

    /** POST /api/auth/login → { access_token, user } */
    @Post('login')
    @Throttle(LIMITS.login)
    @HttpCode(200)
    login(@Body() body: LoginDto) {
        return this.authService.login(body.email, body.password);
    }

    /** POST /api/auth/register → { access_token, user } (always a CUSTOMER account) */
    @Post('register')
    @Throttle(LIMITS.register)
    register(@Body() body: RegisterDto) {
        return this.authService.register(body);
    }

    /** POST /api/auth/register/vendor → { access_token, user } (VENDOR account + PENDING outlet) */
    @Post('register/vendor')
    @Throttle(LIMITS.register)
    registerVendor(@Body() body: RegisterVendorDto) {
        return this.authService.registerVendor(body);
    }
}
