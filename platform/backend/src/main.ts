// FlameFlick — API entry point
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

export function corsOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
    return (env.CORS_ORIGINS || 'http://localhost:3000')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
}

export function configureApp(app: INestApplication) {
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
