import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './filters/http-exception.filter';
import { AuditInterceptor } from './audit/audit.interceptor';

/**
 * Cấu hình HTTP dùng chung cho production (main.ts) và e2e test — để test
 * chạy đúng pipeline thật (prefix, validation, filter, audit).
 */
export function configureApp(app: NestExpressApplication): void {
  // Render/Vercel đứng sau 1 reverse proxy: lấy IP thật của client từ
  // X-Forwarded-For (rate limit theo IP + audit log ipAddress).
  app.set('trust proxy', 1);

  // Security
  app.use(helmet());

  // CORS
  app.enableCors({
    origin: ['http://localhost:5173', process.env.FRONTEND_URL || ''].filter(
      Boolean,
    ),
    credentials: true,
  });

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  // Lấy từ DI để có đủ dependency (AuditService + TenantContext)
  app.useGlobalInterceptors(app.get(AuditInterceptor));
}
