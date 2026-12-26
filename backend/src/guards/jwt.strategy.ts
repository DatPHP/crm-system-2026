import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { assertAccountActive } from '../auth/account-status';

export interface JwtPayload {
  sub: number;
  email: string;
  role: string;
  tenantId: number;
  isPlatformAdmin: boolean;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private usersService: UsersService,
    private tenantContext: TenantContext,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: JwtPayload) {
    // Chưa biết tenant → tra user (kèm tenant) bằng bypass có kiểm soát
    const user = await this.tenantContext.runWithoutTenant(() =>
      this.usersService.findAuthUser(payload.sub),
    );
    if (!user) throw new UnauthorizedException();

    // Token cũ (trước Phase C) không có tenantId, hoặc user đã đổi tenant
    // → 401 để client refresh lấy token mới đúng tenant.
    if (payload.tenantId !== user.tenantId) throw new UnauthorizedException();

    // Kiểm tra MỖI request: khoá tenant / user có hiệu lực ngay lập tức (403)
    assertAccountActive(user);

    // Từ đây mọi query Prisma trong request tự lọc theo tenant của user.
    this.tenantContext.setTenantId(user.tenantId);

    const { tenant, ...rest } = user;
    return { ...rest, tenantName: tenant.name }; // gán vào request.user
  }
}
