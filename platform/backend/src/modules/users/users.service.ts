import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class UsersService {
    constructor(private prisma: PrismaService) {}

    async findPublic(id: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) throw new NotFoundException('User not found');
        return AuthService.publicUser(user);
    }

    /** Name and phone only. Email, role and outlet cannot be changed by the user. */
    async updateProfile(id: string, data: { fullName?: string; phone?: string }) {
        const user = await this.prisma.user.update({
            where: { id },
            data: {
                ...(data.fullName !== undefined ? { fullName: data.fullName.trim() } : {}),
                ...(data.phone !== undefined ? { phone: data.phone.trim() || null } : {}),
            },
        });
        return AuthService.publicUser(user);
    }

    async changePassword(id: string, currentPassword: string, newPassword: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) throw new NotFoundException('User not found');
        if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
            throw new BadRequestException('Current password is incorrect');
        }
        await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(newPassword, 10) } });
        return { message: 'Password changed' };
    }

    findAll() {
        // Never return password hashes.
        return this.prisma.user.findMany({
            select: { id: true, fullName: true, email: true, role: true, vendorId: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
        });
    }
}
