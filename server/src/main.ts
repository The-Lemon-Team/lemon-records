import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import * as path from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('LemonRecordsBootstrap');
  const app = await NestFactory.create(AppModule);
  app.use(express.json({ limit: '15mb' }));
  app.use('/uploads/records', express.static(path.resolve(process.env.LEMON_RECORDS_UPLOADS_DIR || 'uploads/records')));
  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.CORS_ORIGIN || '*' });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Lemon Records (Tops) API')
    .setDescription(
      'Living Records, Time-Stamped Character Likes, Miro-Style 2D Cartoon Multiboards, Core Flows & Seasons Neurons',
    )
    .setVersion('0.1.0')
    .build();
  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, doc);

  const port = Number(process.env.PORT || 3060);
  await app.listen(port, '0.0.0.0');
  logger.log(`Lemon Records API + SSE + MCP listening on http://0.0.0.0:${port}/api`);
}

bootstrap();
