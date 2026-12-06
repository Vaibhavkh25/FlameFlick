// FlameFlick — Auth service: password hashing (bcrypt) + JWT issuance
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDto, RegisterVendorDto } from './auth.dto';

/** Demo credits granted to new customer accounts (simulated currency, no real value). */
export const SIGNUP_BONUS = Number(process.env.DEMO_SIGNUP_CREDITS ?? 500);

/** "Green Leaf Kitchen" -> "GLK-4821". Short, readable and unique enough to retry on a clash. */
export function makeOutletCode(name: string): string {
    const letters =
        name
            .split(/[^A-Za-z0-9]+/)
            .filter(Boolean)
            .map((w) => w[0].toUpperCase())
            .join('')
            .slice(0, 4) || 'OUT';
    return `${letters}-${randomInt(1000, 10000)}`;
}

const isUniqueClash = (err: unknown, field?: string) =>
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === 'P2002' &&
    (!field || JSON.stringify(err.meta?.target ?? '').toLowerCase().replace(/_/g, '').includes(field));

@Injectable()
export class AuthService {
    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
    ) {}

    async login(email: string, password: string) {
        const user = await this.prisma.user.findUnique({ where: { email } });
        // Same error for unknown email and wrong password (no account enumeration).
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            throw new UnauthorizedException('Invalid email or password');
        }
        return this.issue(user);
    }

    /** Customer sign-up. Always creates a CUSTOMER, whatever the request says. */
    async register(data: RegisterDto) {
        const passwordHash = await bcrypt.hash(data.password, 10);
        try {
            const user = await this.prisma.$transaction(async (tx) => {
                const created = await tx.user.create({
                    data: {
                        fullName: data.fullName.trim(),
                        email: data.email,
                        phone: data.phone,
                        passwordHash,
                        role: 'CUSTOMER',
                        walletBalance: SIGNUP_BONUS,
                    },
                });
                if (SIGNUP_BONUS > 0) {
                    await tx.walletTransaction.create({
                        data: { userId: created.id, type: 'BONUS', amount: SIGNUP_BONUS, balance: SIGNUP_BONUS, note: 'Welcome demo credits' },
                    });
                }
                return created;
            });
            return this.issue(user);
        } catch (err) {
            if (isUniqueClash(err)) throw new ConflictException('An account with this email already exists');
            throw err;
        }
    }

    /**
     * Vendor sign-up: creates the outlet (PENDING, closed, no menu yet) and a VENDOR account
     * linked to it. Customers cannot see or order from the outlet until an admin approves it.
     */
    async registerVendor(data: RegisterVendorDto) {
        const passwordHash = await bcrypt.hash(data.password, 10);
        if (await this.prisma.user.findUnique({ where: { email: data.email } })) {
            throw new ConflictException('An account with this email already exists');
        }
        for (let attempt = 0; attempt < 5; attempt++) {
            try {
                const user = await this.prisma.$transaction(async (tx) => {
                    const vendor = await tx.vendor.create({
                        data: {
                            name: data.outletName.trim(),
                            outletCode: makeOutletCode(data.outletName),
                            location: data.location?.trim() || null,
                            cuisine: (data.cuisine ?? []).map((c) => c.trim()).filter(Boolean),
                            status: 'PENDING',
                            isOpen: false,
                        },
                    });
                    return tx.user.create({
                        data: {
                            fullName: data.fullName.trim(),
                            email: data.email,
                            phone: data.phone,
                            passwordHash,
                            role: 'VENDOR',
                            vendorId: vendor.id,
                        },
                    });
                });
                return this.issue(user);
            } catch (err) {
                if (isUniqueClash(err, 'outletcode')) continue; // try another code
                if (isUniqueClash(err)) throw new ConflictException('An account with this email already exists');
                throw err;
            }
        }
        throw new ConflictException('Could not create a unique outlet code, please try again');
    }

    private issue(user: User) {
        const payload = { sub: user.id, email: user.email, role: user.role };
        return {
            access_token: this.jwtService.sign(payload),
            user: AuthService.publicUser(user),
        };
    }

    static publicUser(user: User) {
        return {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            role: user.role,
            vendorId: user.vendorId,
            walletBalance: Number(user.walletBalance),
            createdAt: user.createdAt,
        };
    }
}
