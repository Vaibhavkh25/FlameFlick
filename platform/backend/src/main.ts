// FlameFlick — API entry point
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

export function corsOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
    return (env.CORS_ORIGINS || 'http://localhost:3000')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
}

/**
 * TRUST_PROXY: how many reverse proxies sit in front of the API (for example 1 on Render or behind
 * nginx). Express then reads the client's address from X-Forwarded-For, which rate limiting needs.
 * Leave unset when the API is reached directly, so the header cannot be forged.
 */
export function trustProxySetting(env: NodeJS.ProcessEnv = process.env): number | false {
    const hops = Number(env.TRUST_PROXY);
    return Number.isInteger(hops) && hops > 0 ? hops : false;
}

export function configureApp(app: INestApplication) {
    const trust = trustProxySetting();
    if (trust) (app as NestExpressApplication).set('trust proxy', trust);
    app.enableCors({ origin: corsOrigins(), credentials: true });
    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );
    app.setGlobalPrefix('api');
    app.enableShutdownHooks();
}

async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    configureApp(app);
    const port = Number(process.env.PORT) || 3001;
    await app.listen(port);
    Logger.log(`FlameFlick API listening on http://localhost:${port}/api`, 'Bootstrap');
}

if (require.main === module) {
    bootstrap();
}
