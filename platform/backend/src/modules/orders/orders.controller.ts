// FlameFlick — Orders endpoints. The customer is always the authenticated user.
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../../common/auth';
import { CreateOrderDto } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
    constructor(private ordersService: OrdersService) {}

    /** POST /api/orders/quote — price a cart without creating an order (public). */
    @Post('quote')
    quote(@Body() body: CreateOrderDto) {
        return this.ordersService.quote(body);
    }

    /** POST /api/orders — create an order awaiting payment. */
    @Post()
    @UseGuards(JwtAuthGuard)
    create(@CurrentUser() user: AuthUser, @Body() body: CreateOrderDto) {
        return this.ordersService.createOrder(user.id, body);
    }

    @Get('mine')
    @UseGuards(JwtAuthGuard)
    mine(@CurrentUser() user: AuthUser) {
        return this.ordersService.findByUser(user.id);
    }

    @Get(':id')
    @UseGuards(JwtAuthGuard)
    getOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
        return this.ordersService.findForUser(user, id);
    }

    @Get(':id/status')
    @UseGuards(JwtAuthGuard)
    async getStatus(@CurrentUser() user: AuthUser, @Param('id') id: string) {
        const o = await this.ordersService.findForUser(user, id);
        return { id: o.id, orderStatus: o.orderStatus, paymentStatus: o.paymentStatus, pickupCode: o.pickupCode, updatedAt: o.updatedAt };
    }

    /** POST /api/orders/:id/cancel — customer cancels before preparation starts (wallet payments are refunded). */
    @Post(':id/cancel')
    @UseGuards(JwtAuthGuard)
    cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
        return this.ordersService.cancel(user, id);
    }
}
