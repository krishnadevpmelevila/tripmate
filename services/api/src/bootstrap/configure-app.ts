import {
  StandardSchemaValidationPipe,
  VersioningType,
  type INestApplication,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppConfig } from '../config/app-config.js';

export const API_PREFIX = 'api';

/**
 * HTTP pipeline shared by main.ts and the e2e tests so both exercise the same app.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfig);
  const express = app as NestExpressApplication;

  express.disable('x-powered-by');
  if (config.get('TRUST_PROXY')) express.set('trust proxy', 1);
  express.useBodyParser('json', { limit: '100kb' });

  app.use(helmet());
  app.enableCors({
    origin: config.get('CORS_ORIGINS'),
    credentials: true,
    exposedHeaders: ['x-request-id'],
    maxAge: 600,
  });

  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();

  if (config.get('OPENAPI_ENABLED')) {
    const doc = new DocumentBuilder()
      .setTitle('TripMate API')
      .setDescription(
        'Carpooling & bikepooling for daily commuters. See docs/API_DOCUMENTATION.md.',
      )
      .setVersion(config.get('APP_VERSION'))
      .addBearerAuth()
      .build();
    SwaggerModule.setup(`${API_PREFIX}/docs`, app, () => SwaggerModule.createDocument(app, doc));
  }
}
