// FlameFlick — rate limiting for sign-in, sign-up and password changes.
//
// Two counters run side by side on every guarded route:
//   ip       — requests from one network address. Kept generous, because a kiosk at a venue sends
//              every customer's sign-up from the same address.
//   account  — attempts against one account (the email being signed in to, or the signed-in user
//              for a password change), so guessing one account's password is slow from any address.
// Limits are kept in memory. That is enough for one API instance; with several instances behind a
// load balancer, use a shared store (for example Redis) instead.
import { ExecutionContext } from '@nestjs/common';
import { ThrottlerModuleOptions } from '@nestjs/throttler';

const MINUTE = 60_000;

export function clientIp(req: Record<string, any>): string {
    return String(req.ip || req.socket?.remoteAddress || 'unknown');
}

export function accountKey(req: Record<string, any>): string {
    if (req.user?.id) return `user:${req.user.id}`;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email ? `email:${email}` : `ip:${clientIp(req)}`;
}

/** RATE_LIMIT=off turns limiting off (automated end-to-end tests only). */
export function rateLimitDisabled(env: NodeJS.ProcessEnv = process.env): boolean {
    return env.RATE_LIMIT === 'off' && env.NODE_ENV !== 'production';
}

export function throttlerOptions(): ThrottlerModuleOptions {
    return {
        skipIf: (_ctx: ExecutionContext) => rateLimitDisabled(),
        errorMessage: 'Too many attempts. Please wait a few minutes and try again.',
        throttlers: [
            { name: 'ip', ttl: 5 * MINUTE, limit: 60, getTracker: (req) => clientIp(req) },
            { name: 'account', ttl: 5 * MINUTE, limit: 10, getTracker: (req) => accountKey(req) },
        ],
    };
}

/** Per-route limits, used with @Throttle(). */
export const LIMITS = {
    login: { ip: { ttl: 5 * MINUTE, limit: 60 }, account: { ttl: 5 * MINUTE, limit: 10 } },
    register: { ip: { ttl: 10 * MINUTE, limit: 30 }, account: { ttl: 10 * MINUTE, limit: 5 } },
    passwordChange: { ip: { ttl: 15 * MINUTE, limit: 30 }, account: { ttl: 15 * MINUTE, limit: 5 } },
};
