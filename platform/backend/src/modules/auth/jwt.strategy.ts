// FlameFlick — JWT strategy (Passport): resolves the bearer token to a live user
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser, jwtSecret } from '../../common/auth';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(private prisma: PrismaService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: jwtSecret(),
        });
    }

    async validate(payload: { sub: string }): Promise<AuthUser> {
        const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user) throw new UnauthorizedException();
        // Role is read from the database, not the token, so role changes apply immediately.
        return { id: user.id, email: user.email, role: user.role, vendorId: user.vendorId };
    }
}
