import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/**
 * Chỉ cho người vận hành nền tảng (users.isPlatformAdmin = true).
 * Tách biệt hoàn toàn với role trong công ty: SUPER_ADMIN của một tenant
 * KHÔNG phải platform admin. Dùng sau JwtAuthGuard.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: { isPlatformAdmin?: boolean } }>();
    if (request.user?.isPlatformAdmin !== true) {
      throw new ForbiddenException('Platform administrator access required');
    }
    return true;
  }
}
