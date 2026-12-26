import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import {
  TenantContextMissingError,
  TenantScopeProvider,
} from '../prisma/tenant.extension';

const TENANT_ID = 'tenantId';
const BYPASS = 'tenantBypass';

/**
 * Tenant hiện tại của request, lưu trong AsyncLocalStorage (nestjs-cls).
 *
 * - HTTP: ClsMiddleware mở context cho mỗi request; JwtStrategy gán tenantId
 *   sau khi xác thực token. Mọi code chạy trong request (service, Prisma
 *   extension, interactive $transaction, cache...) đọc được mà không cần truyền.
 * - Không dùng request-scoped provider: nó kéo cả chuỗi dependency thành
 *   request-scoped (chậm) và không chạy được với WebSocket Gateway.
 */
@Injectable()
export class TenantContext implements TenantScopeProvider {
  constructor(private readonly cls: ClsService) {}

  /** tenantId hiện tại, hoặc null nếu chưa xác thực / ngoài request. */
  getTenantId(): number | null {
    if (!this.cls.isActive()) return null;
    const id = this.cls.get<number | undefined>(TENANT_ID);
    return typeof id === 'number' ? id : null;
  }

  /** tenantId hiện tại, ném lỗi nếu thiếu — dùng ở mọi chỗ ghi dữ liệu. */
  requireTenantId(): number {
    const id = this.getTenantId();
    if (id === null) throw new TenantContextMissingError();
    return id;
  }

  /** Gán tenant cho context đang chạy (gọi một lần sau khi xác thực). */
  setTenantId(tenantId: number): void {
    this.cls.set(TENANT_ID, tenantId);
  }

  /** true khi đang trong runWithoutTenant (Platform Admin, đăng nhập, script). */
  isBypassed(): boolean {
    return this.cls.isActive() && this.cls.get<boolean>(BYPASS) === true;
  }

  /**
   * Chạy fn trong context của một tenant cụ thể (context con: không làm
   * thay đổi context bên ngoài). Dùng cho đăng ký công ty, job nền, test.
   */
  runAsTenant<T>(tenantId: number, fn: () => T | Promise<T>): Promise<T> {
    return this.cls.run({ ifNested: 'inherit' }, async () => {
      this.cls.set(TENANT_ID, tenantId);
      this.cls.set(BYPASS, false);
      // await BÊN TRONG context: PrismaPromise là lazy, query chỉ chạy khi
      // .then() được gọi — nếu trả thẳng ra ngoài, query sẽ chạy sau khi
      // context con đã kết thúc (mất tenant / mất bypass).
      return await fn();
    });
  }

  /**
   * Bypass CÓ KIỂM SOÁT: tắt lọc tenant cho fn. Chỉ dùng cho
   * - tra user theo email/id trước khi biết tenant (login, JWT, refresh)
   * - API Platform Admin (đã qua PlatformAdminGuard)
   * Mọi chỗ gọi phải grep được bằng "runWithoutTenant" để review.
   */
  runWithoutTenant<T>(fn: () => T | Promise<T>): Promise<T> {
    return this.cls.run({ ifNested: 'inherit' }, async () => {
      this.cls.set(BYPASS, true);
      return await fn(); // xem ghi chú ở runAsTenant
    });
  }
}
