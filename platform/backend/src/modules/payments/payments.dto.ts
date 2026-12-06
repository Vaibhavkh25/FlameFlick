import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PayOrderDto {
    @IsString()
    @MaxLength(64)
    orderId!: string;
}

export class RazorpayVerifyDto extends PayOrderDto {
    @IsString() @MaxLength(64) razorpay_order_id!: string;
    @IsString() @MaxLength(64) razorpay_payment_id!: string;
    @IsString() @MaxLength(256) razorpay_signature!: string;
}

export class PaymentFailedDto extends PayOrderDto {
    @IsOptional() @IsString() @MaxLength(300) reason?: string;
}
