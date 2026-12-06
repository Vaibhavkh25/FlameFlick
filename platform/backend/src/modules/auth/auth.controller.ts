// FlameFlick — Auth controller
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto, RegisterVendorDto } from './auth.dto';

@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService) {}

    /** POST /api/auth/login → { access_token, user } */
    @Post('login')
    @HttpCode(200)
    login(@Body() body: LoginDto) {
        return this.authService.login(body.email, body.password);
    }

    /** POST /api/auth/register → { access_token, user } (always a CUSTOMER account) */
    @Post('register')
    register(@Body() body: RegisterDto) {
        return this.authService.register(body);
    }

    /** POST /api/auth/register/vendor → { access_token, user } (VENDOR account + PENDING outlet) */
    @Post('register/vendor')
    registerVendor(@Body() body: RegisterVendorDto) {
        return this.authService.registerVendor(body);
    }
}
