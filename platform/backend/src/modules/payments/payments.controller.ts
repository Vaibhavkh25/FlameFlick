// FlameFlick — Payments: simulated demo wallet + Razorpay (when configured)
import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../../common/auth';
import { PaymentFailedDto, PayOrderDto, RazorpayVerifyDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
    constructor(private payments: PaymentsService) {}

    /** GET /api/payments/config — which payment methods are available (public, no secrets). */
    @Get('config')
    config() {
        return this.payments.config();
    }

    /** Pay with SIMULATED FlameFlick Wallet demo credits. No real money moves. */
    @Post('demo-wallet')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    payWithWallet(@CurrentUser() user: AuthUser, @Body() body: PayOrderDto) {
        return this.payments.payWithDemoWallet(user, body.orderId);
    }

    @Post('razorpay/order')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    razorpayOrder(@CurrentUser() user: AuthUser, @Body() body: PayOrderDto) {
        return this.payments.createRazorpayOrder(user, body.orderId);
    }

    @Post('razorpay/verify')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    razorpayVerify(@CurrentUser() user: AuthUser, @Body() body: RazorpayVerifyDto) {
        return this.payments.verifyRazorpay(user, body);
    }

    /** Called by the checkout when Razorpay reports a failure or the user closes the dialog. */
    @Post('failed')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    failed(@CurrentUser() user: AuthUser, @Body() body: PaymentFailedDto) {
        return this.payments.markFailed(user, body.orderId, body.reason);
    }
}
