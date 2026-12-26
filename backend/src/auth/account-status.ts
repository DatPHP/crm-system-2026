import { ForbiddenException } from '@nestjs/common';

/** Mã lỗi để frontend phân biệt "bị khoá" (403) với "token hết hạn" (401). */
export const AUTH_ERROR = {
  TENANT_SUSPENDED: 'TENANT_SUSPENDED',
  USER_DEACTIVATED: 'USER_DEACTIVATED',
} as const;

/** Kiểm tra user + tenant còn hoạt động — dùng chung cho login, refresh, JWT. */
export function assertAccountActive(user: {
  isActive: boolean;
  tenant: { isActive: boolean };
}): void {
  if (!user.tenant.isActive) {
    throw new ForbiddenException({
      message: 'Your company account has been suspended',
      code: AUTH_ERROR.TENANT_SUSPENDED,
    });
  }
  if (!user.isActive) {
    throw new ForbiddenException({
      message: 'Your account has been deactivated',
      code: AUTH_ERROR.USER_DEACTIVATED,
    });
  }
}
