import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';
import { AuditService } from './audit.service';
import { TenantContext } from '../tenant/tenant-context.service';

// Map method → action
const METHOD_ACTION_MAP: Record<string, 'CREATE' | 'UPDATE' | 'DELETE'> = {
  POST: 'CREATE',
  PATCH: 'UPDATE',
  PUT: 'UPDATE',
  DELETE: 'DELETE',
};

// Map route segment → entity (thêm resource mới ở đây)
const ENTITY_MAP: Record<string, string> = {
  orders: 'Order',
  products: 'Product',
  customers: 'Customer',
  categories: 'Category',
  users: 'User',
  notifications: 'Notification',
  tenants: 'Tenant',
};

/** Field không bao giờ được ghi vào audit log (so khớp không phân biệt hoa thường). */
const SENSITIVE_KEY = /pass(word)?|token|secret|otp|authorization|api[-_]?key/i;
const REDACTED = '[REDACTED]';

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((v) => redactSensitive(v, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY.test(key)
      ? REDACTED
      : redactSensitive(v, depth + 1);
  }
  return out;
}

function extractEntity(url: string): string {
  const segments = url.split('?')[0].split('/').filter(Boolean);
  for (const seg of segments) {
    if (ENTITY_MAP[seg]) return ENTITY_MAP[seg];
  }
  return 'Unknown';
}

function extractEntityId(url: string): number | undefined {
  const segments = url.split('?')[0].split('/').filter(Boolean);
  for (const seg of segments) {
    if (/^\d+$/.test(seg)) return Number(seg);
  }
  return undefined;
}

interface AuditUser {
  id: number;
  name: string;
  role: string;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private auditService: AuditService,
    private tenantContext: TenantContext,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method;

    // Chỉ log mutation requests
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return next.handle();
    }

    // Bỏ qua auth / upload / export
    const url = request.url;
    if (
      url.includes('/auth/') ||
      url.includes('/upload/') ||
      url.includes('/export/')
    ) {
      return next.handle();
    }

    const action = METHOD_ACTION_MAP[method];
    const entity = extractEntity(url);
    const entityId = extractEntityId(url);
    const before =
      method !== 'POST' ? redactSensitive(request.body) : undefined;
    const ipAddress =
      request.ip || (request.headers['x-forwarded-for'] as string);
    const userAgent = request.headers['user-agent'];

    return next.handle().pipe(
      tap((responseData) => {
        // Guard chạy trước interceptor → user + tenant đã có trong request
        const user = (request as Request & { user?: AuditUser }).user;
        const tenantId = this.tenantContext.getTenantId();
        if (!user || !tenantId) return; // chưa auth → không ghi

        // Ghi log đúng tenant của request, kể cả khi chạy sau khi response xong
        void this.tenantContext.runAsTenant(tenantId, () =>
          this.auditService.log({
            userId: user.id,
            userName: user.name,
            userRole: user.role,
            action,
            entity,
            entityId,
            before,
            after:
              action !== 'DELETE' ? redactSensitive(responseData) : undefined,
            ipAddress: String(ipAddress || ''),
            userAgent: String(userAgent || ''),
          }),
        );
      }),
    );
  }
}
