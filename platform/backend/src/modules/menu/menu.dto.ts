import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUrl, MaxLength, Min, MinLength } from 'class-validator';

export class CreateMenuItemDto {
    @IsString()
    vendorId!: string;

    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name!: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    description?: string;

    @IsOptional()
    @IsUrl()
    imageUrl?: string;

    @IsOptional()
    @IsString()
    category?: string;

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    price!: number;

    @IsOptional() @IsBoolean() isVeg?: boolean;
    @IsOptional() @IsBoolean() isBestseller?: boolean;
    @IsOptional() @IsBoolean() isAvailable?: boolean;
    @IsOptional() @IsInt() @Min(0) calories?: number;
    @IsOptional() @IsNumber() @Min(0) proteinG?: number;
    @IsOptional() @IsNumber() @Min(0) carbsG?: number;
    @IsOptional() @IsNumber() @Min(0) fatG?: number;
}

export class UpdateMenuItemDto extends PartialType(CreateMenuItemDto) {}
