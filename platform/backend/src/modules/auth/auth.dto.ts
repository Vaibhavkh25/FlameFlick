import { ArrayMaxSize, IsArray, IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class LoginDto {
    @Transform(trimLower)
    @IsEmail()
    email!: string;

    @IsString()
    @MinLength(1)
    @MaxLength(128)
    password!: string;
}

export class RegisterDto {
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    fullName!: string;

    @Transform(trimLower)
    @IsEmail()
    email!: string;

    @IsString()
    @MinLength(8, { message: 'password must be at least 8 characters' })
    @MaxLength(128)
    password!: string;

    @IsOptional()
    @Matches(/^[0-9+\-\s]{7,20}$/, { message: 'phone must contain 7-20 digits' })
    phone?: string;
}

/** A vendor signs up together with their outlet. The outlet stays PENDING until an admin approves it. */
export class RegisterVendorDto extends RegisterDto {
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    outletName!: string;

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
}
