import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { TenantContext } from '../tenant/tenant-context.service';

export interface JwtPayload {
  sub: number;
  email: string;
  role: string;
  tenantId?: number;
  isPlatformAdmin?: boolean;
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
    // Chưa biết tenant → tra user bằng bypass có kiểm soát
    const user = await this.tenantContext.runWithoutTenant(() =>
      this.usersService.findById(payload.sub),
    );
    if (!user) throw new UnauthorizedException();

    // Từ đây mọi query Prisma trong request tự lọc theo tenant của user.
    // Lấy tenantId từ DB (nguồn sự thật), không tin payload.
    this.tenantContext.setTenantId(user.tenantId);
    return user; // gán vào request.user
  }
}
