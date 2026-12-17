import 'reflect-metadata';
import dotenv from 'dotenv';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Server } from 'node:http';
import { AppModule } from './app.module';
import { StructuredLogger } from './logging/structured.logger';
import { initSentry } from './observability/sentry';

export async function createApplication() {
  dotenv.config({
    path: '../../.env',
    override: process.env.NODE_ENV !== 'test',
  });
  initSentry(
    process.env.SENTRY_DSN,
    process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? 'development',
  );
  const logger = new StructuredLogger();
  const app = await NestFactory.create<INestApplication<Server>>(AppModule, {
    logger,
  });

  app.use(helmet());

  const config = app.get(ConfigService);
  const allowedOrigins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Maalik Terminal API')
      .setDescription('Property and home services platform API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  return app;
}

async function bootstrap() {
  const app = await createApplication();
  const config = app.get(ConfigService);
  await app.listen(config.get<number>('API_PORT') ?? 3001);
}

if (require.main === module) {
  void bootstrap();
}
