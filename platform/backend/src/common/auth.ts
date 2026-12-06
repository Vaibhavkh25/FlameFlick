// FlameFlick — authentication & authorisation helpers
import { CanActivate, ExecutionContext, Injectable, SetMetadata, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '@prisma/client';

export interface AuthUser {
    id: string;
    email: string;
    role: UserRole;
    vendorId: string | null;
}

export const ROLES_KEY = 'roles';
/** Restrict a route to the given roles (use together with JwtAuthGuard). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Validates the `Authorization: Bearer <jwt>` header. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
        if (!required || required.length === 0) return true;
        const user = context.switchToHttp().getRequest().user as AuthUser | undefined;
        return !!user && required.includes(user.role);
    }
}

/** Injects the authenticated user (set by JwtStrategy.validate). */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
    return ctx.switchToHttp().getRequest().user;
});

export function jwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production');
        }
        return 'flameflick-local-dev-secret-not-for-production-use';
    }
    return secret;
}
