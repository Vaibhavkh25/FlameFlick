import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { AuthService, makeOutletCode } from './auth.service';

const jwt = { sign: jest.fn(() => 'signed-token') } as any;

function clash(target: string) {
    return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test', meta: { target } });
}

function mockPrisma() {
    const tx = {
        user: { create: jest.fn(async ({ data }: any) => ({ id: 'u1', createdAt: new Date(), walletBalance: 0, vendorId: null, phone: null, ...data })) },
        vendor: { create: jest.fn(async ({ data }: any) => ({ id: 'v1', ...data })) },
        walletTransaction: { create: jest.fn() },
    };
    const prisma = {
        user: { findUnique: jest.fn(async () => null), update: jest.fn() },
        $transaction: jest.fn(async (fn: any) => fn(tx)),
    };
    return { prisma, tx };
}

const base = { fullName: 'Asha Rao', email: 'asha@example.test', password: 'long-enough' };

describe('makeOutletCode', () => {
    it('uses the initials of the outlet name and four digits', () => {
        expect(makeOutletCode('Green Leaf Kitchen')).toMatch(/^GLK-\d{4}$/);
        expect(makeOutletCode('chai & co.')).toMatch(/^CC-\d{4}$/);
        expect(makeOutletCode('!!!')).toMatch(/^OUT-\d{4}$/);
    });
});

describe('AuthService.register', () => {
    it('always creates a customer with welcome credits', async () => {
        const { prisma, tx } = mockPrisma();
        const res = await new AuthService(prisma as any, jwt).register({ ...base, role: 'ADMIN' } as any);
        expect(tx.user.create.mock.calls[0][0].data.role).toBe('CUSTOMER');
        expect(res.user.role).toBe('CUSTOMER');
        expect(res.access_token).toBe('signed-token');
    });
});

describe('AuthService.registerVendor', () => {
    it('creates a pending, closed outlet and a vendor account linked to it', async () => {
        const { prisma, tx } = mockPrisma();
        const res = await new AuthService(prisma as any, jwt).registerVendor({ ...base, outletName: 'Green Leaf', location: ' Block B ', cuisine: [' Salads ', ''] });
        const vendorData = tx.vendor.create.mock.calls[0][0].data;
        expect(vendorData).toMatchObject({ name: 'Green Leaf', location: 'Block B', cuisine: ['Salads'], status: 'PENDING', isOpen: false });
        const userData = tx.user.create.mock.calls[0][0].data;
        expect(userData).toMatchObject({ role: 'VENDOR', vendorId: 'v1' });
        expect(userData.walletBalance).toBeUndefined();
        expect(res.user.role).toBe('VENDOR');
    });

    it('rejects an email that is already registered', async () => {
        const { prisma } = mockPrisma();
        prisma.user.findUnique.mockResolvedValueOnce({ id: 'existing' } as any);
        await expect(new AuthService(prisma as any, jwt).registerVendor({ ...base, outletName: 'X Y' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('retries with a new outlet code when the code is taken', async () => {
        const { prisma, tx } = mockPrisma();
        tx.vendor.create.mockRejectedValueOnce(clash('vendors_outlet_code_key'));
        const res = await new AuthService(prisma as any, jwt).registerVendor({ ...base, outletName: 'Green Leaf' });
        expect(tx.vendor.create).toHaveBeenCalledTimes(2);
        expect(res.user.role).toBe('VENDOR');
    });
});

describe('UsersService.changePassword', () => {
    it('refuses a wrong current password and stores a new hash for the right one', async () => {
        const passwordHash = await bcrypt.hash('old-password', 4);
        const prisma = { user: { findUnique: jest.fn(async () => ({ id: 'u1', passwordHash })), update: jest.fn() } };
        const svc = new UsersService(prisma as any);
        await expect(svc.changePassword('u1', 'wrong', 'new-password-1')).rejects.toBeInstanceOf(BadRequestException);
        expect(prisma.user.update).not.toHaveBeenCalled();
        await svc.changePassword('u1', 'old-password', 'new-password-1');
        const newHash = (prisma.user.update.mock.calls[0] as any)[0].data.passwordHash;
        expect(await bcrypt.compare('new-password-1', newHash)).toBe(true);
    });
});
