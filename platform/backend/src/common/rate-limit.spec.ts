import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { AddressInfo } from 'net';
import { configureApp, trustProxySetting } from '../main';
import { AuthController } from '../modules/auth/auth.controller';
import { AuthService } from '../modules/auth/auth.service';
import { accountKey, rateLimitDisabled, throttlerOptions } from './rate-limit';

describe('rate limiting', () => {
    let app: INestApplication;
    let base: string;
    const login = jest.fn(async () => ({ access_token: 't', user: {} }));

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [ThrottlerModule.forRoot(throttlerOptions())],
            controllers: [AuthController],
            providers: [{ provide: AuthService, useValue: { login, register: jest.fn(), registerVendor: jest.fn() } }],
        }).compile();
        app = moduleRef.createNestApplication();
        configureApp(app);
        await app.listen(0);
        base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
    });

    afterAll(() => app.close());

    const attempt = (email: string) =>
        fetch(`${base}/auth/login`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email, password: 'wrong-password' }),
        });

    it('blocks the 11th sign-in attempt for one account within 5 minutes', async () => {
        for (let i = 0; i < 10; i++) expect((await attempt('victim@example.com')).status).toBe(200);
        const blocked = await attempt('Victim@Example.com ');
        expect(blocked.status).toBe(429);
        expect((await blocked.json()).message).toMatch(/Too many attempts/);
        expect(login).toHaveBeenCalledTimes(10);
    });

    it('still lets other accounts sign in from the same address', async () => {
        expect((await attempt('someone-else@example.com')).status).toBe(200);
    });

    it('keys attempts by signed-in user, then email, then address', () => {
        expect(accountKey({ user: { id: 'u1' }, body: { email: 'a@b.c' } })).toBe('user:u1');
        expect(accountKey({ body: { email: ' A@B.c ' } })).toBe('email:a@b.c');
        expect(accountKey({ ip: '10.0.0.1', body: {} })).toBe('ip:10.0.0.1');
    });

    it('can only be switched off outside production', () => {
        expect(rateLimitDisabled({ RATE_LIMIT: 'off', NODE_ENV: 'development' })).toBe(true);
        expect(rateLimitDisabled({ RATE_LIMIT: 'off', NODE_ENV: 'production' })).toBe(false);
        expect(rateLimitDisabled({})).toBe(false);
    });

    it('trusts proxies only when TRUST_PROXY is a positive whole number', () => {
        expect(trustProxySetting({ TRUST_PROXY: '1' })).toBe(1);
        expect(trustProxySetting({ TRUST_PROXY: 'true' })).toBe(false);
        expect(trustProxySetting({})).toBe(false);
    });
});
