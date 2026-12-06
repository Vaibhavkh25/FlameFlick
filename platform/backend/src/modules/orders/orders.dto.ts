import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export const MAX_QTY_PER_ITEM = 20;

export class CartLineDto {
    @IsString()
    @MaxLength(64)
    menuItemId!: string;

    @IsInt()
    @Min(1)
    @Max(MAX_QTY_PER_ITEM)
    quantity!: number;
}

export class CreateOrderDto {
    @ValidateNested({ each: true })
    @Type(() => CartLineDto)
    @ArrayMinSize(1, { message: 'Cart is empty' })
    @ArrayMaxSize(50)
    items!: CartLineDto[];

    @IsOptional()
    @IsString()
    @MaxLength(32)
    promoCode?: string;
}
