import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const body =
      exception instanceof HttpException
        ? (exception.getResponse() as { message?: unknown; code?: string })
        : undefined;

    const message =
      exception instanceof HttpException
        ? body?.message || exception.message
        : 'Internal server error';

    // Lỗi không phải HttpException (vd. TenantContextMissingError) không
    // được lộ chi tiết ra client, nhưng phải được ghi log để điều tra.
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        `${request.method} ${request.url} → ${String(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      // Mã lỗi máy-đọc-được (vd. TENANT_SUSPENDED) để frontend xử lý riêng
      ...(typeof body?.code === 'string' && { code: body.code }),
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
