import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: '5mb' }); // bulk import sends many rows
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.use(helmet());
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  const origins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim());
  app.enableCors({ origin: origins, credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-Workstation'] });
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  if (process.env.SWAGGER_ENABLED !== 'false') {
    const doc = new DocumentBuilder()
      .setTitle('New Auto Palace API')
      .setDescription('Spare parts management & smart POS - REST API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, doc));
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  new Logger('Bootstrap').log(`API running on http://localhost:${port}/api  (docs: /api/docs)`);
}

if (require.main === module) void bootstrap();
