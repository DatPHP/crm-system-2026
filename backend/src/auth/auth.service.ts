import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  GoneException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Prisma, Role } from '@prisma/client';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterCompanyDto } from './dto/register-company.dto';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { MailService } from '../mail/mail.service';
import * as crypto from 'crypto';
import { TenantContext } from '../tenant/tenant-context.service';
import { slugify } from '../common/utils/slugify';
import { assertAccountActive } from './account-status';

export { AUTH_ERROR, assertAccountActive } from './account-status';

export interface AuthUserRecord {
  id: number;
  name: string;
  email: string;
  role: Role;
  avatar?: string | null;
  isActive: boolean;
  isPlatformAdmin: boolean;
  tenantId: number;
  tenant: {
    id: number;
    name: string;
    slug: string;
    plan: string;
    isActive: boolean;
  };
}

const TENANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  plan: true,
  isActive: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
    private mailService: MailService,
    private tenantContext: TenantContext,
  ) {}

  /**
   * Đăng ký công khai vào tenant có sẵn đã bị tắt (Phase C): người lạ không
   * được tự gia nhập công ty của người khác. Tạo công ty mới qua
   * /auth/register-company; nhân viên do SUPER_ADMIN/ADMIN mời.
   */
  register(): never {
    throw new GoneException(
      'Public sign-up into an existing company is disabled. Create a company via /auth/register-company or ask your company admin to invite you.',
    );
  }

  // ─── ĐĂNG KÝ CÔNG TY: Tenant + SUPER_ADMIN trong cùng 1 transaction ──
  async registerCompany(dto: RegisterCompanyDto) {
    const email = dto.email.trim().toLowerCase();
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    let user: AuthUserRecord;
    try {
      // Bypass có kiểm soát: tenant chưa tồn tại; mọi bản ghi gán tenantId tường minh
      user = await this.tenantContext.runWithoutTenant(() =>
        this.prisma.$transaction(async (tx) => {
          const existing = await tx.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
          });
          if (existing) throw new ConflictException('Email already exists');

          const tenant = await tx.tenant.create({
            data: {
              name: dto.companyName.trim(),
              slug: await this.uniqueSlug(tx, dto.companyName),
              plan: 'FREE',
            },
          });

          await tx.tenantSequence.create({
            data: { tenantId: tenant.id, name: 'order', value: 0 },
          });

          return tx.user.create({
            data: {
              tenantId: tenant.id,
              name: dto.name.trim(),
              email,
              password: hashedPassword,
              role: 'SUPER_ADMIN', // chủ công ty
            },
            include: { tenant: { select: TENANT_SELECT } },
          });
        }),
      );
    } catch (e) {
      // Hai request cùng email đồng thời → unique violation
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Email already exists');
      }
      throw e;
    }

    const tokens = await this.generateTokens(user);

    this.mailService
      .sendWelcomeEmail(user.name, user.email, user.tenant.name)
      .catch(() => {});

    return {
      message: 'Company registered successfully',
      ...tokens,
      user: this.toAuthUser(user),
    };
  }

  async login(dto: LoginDto) {
    // Email unique toàn cục → tra trước khi biết tenant (bypass có kiểm soát)
    const user = await this.tenantContext.runWithoutTenant(() =>
      this.findAuthUserBy({ email: dto.email.trim() }),
    );
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) throw new UnauthorizedException('Invalid credentials');

    // Chỉ báo "bị khoá" sau khi mật khẩu đúng — không lộ trạng thái cho người lạ
    assertAccountActive(user);

    const tokens = await this.generateTokens(user);
    return {
      message: 'Login successful',
      ...tokens,
      user: this.toAuthUser(user),
    };
  }

  async refresh(refreshToken: string) {
    const tokenRecord = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!tokenRecord) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (tokenRecord.expiresAt < new Date()) {
      await this.prisma.refreshToken.deleteMany({
        where: { id: tokenRecord.id },
      });
      throw new UnauthorizedException(
        'Refresh token expired, please login again',
      );
    }

    // Xoay vòng: token cũ chỉ dùng được 1 lần. deleteMany = "giành" token một
    // cách nguyên tử: 2 request song song cùng token → chỉ 1 cái xoá được (count 1),
    // cái còn lại nhận 401 thay vì lỗi P2025 → 500.
    const claimed = await this.prisma.refreshToken.deleteMany({
      where: { id: tokenRecord.id },
    });
    if (claimed.count !== 1) {
      throw new UnauthorizedException('Refresh token already used');
    }

    const user = await this.tenantContext.runWithoutTenant(() =>
      this.findAuthUserBy({ id: tokenRecord.userId }),
    );
    if (!user) throw new UnauthorizedException('Invalid refresh token');

    // Token cấp cho tenant khác (user bị chuyển tenant) → không dùng được nữa
    if (
      tokenRecord.tenantId !== null &&
      tokenRecord.tenantId !== user.tenantId
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    assertAccountActive(user);

    const tokens = await this.generateTokens(user);
    return {
      message: 'Token refreshed',
      ...tokens,
      user: this.toAuthUser(user),
    };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
    return { message: 'Logged out successfully' };
  }

  private findAuthUserBy(where: { email: string } | { id: number }) {
    return this.prisma.user.findUnique({
      where,
      include: { tenant: { select: TENANT_SELECT } },
    });
  }

  private toAuthUser(user: AuthUserRecord) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar ?? null,
      isPlatformAdmin: user.isPlatformAdmin,
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        plan: user.tenant.plan,
      },
    };
  }

  private async uniqueSlug(
    tx: Prisma.TransactionClient,
    companyName: string,
  ): Promise<string> {
    const base = slugify(companyName) || 'company';
    let slug = base;
    for (let i = 0; i < 5; i++) {
      const taken = await tx.tenant.findUnique({ where: { slug } });
      if (!taken) return slug;
      slug = `${base}-${crypto.randomBytes(3).toString('hex')}`;
    }
    return `${base}-${uuidv4().slice(0, 8)}`;
  }

  private async generateTokens(user: {
    id: number;
    email: string;
    role: string;
    tenantId: number;
    isPlatformAdmin: boolean;
  }) {
    const accessToken = this.jwtService.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        isPlatformAdmin: user.isPlatformAdmin,
      },
      { expiresIn: '15m' },
    );

    const refreshToken = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        tenantId: user.tenantId,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  // ─── FORGOT / RESET PASSWORD (giữ nguyên luồng) ──────────────────
  async forgotPassword(email: string) {
    const user = await this.tenantContext.runWithoutTenant(() =>
      this.usersService.findByEmail(email.trim()),
    );

    // Không báo lỗi nếu email không tồn tại — bảo mật
    if (!user) {
      return { message: 'If email exists, reset link has been sent' };
    }

    // Tạo reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 phút

    // Lưu vào DB
    await this.prisma.passwordResetToken.upsert({
      where: { userId: user.id },
      create: { userId: user.id, token: hashedToken, expiresAt },
      update: { token: hashedToken, expiresAt },
    });

    // Gửi email
    await this.mailService.sendResetPassword(user.name, user.email, resetToken);

    return { message: 'If email exists, reset link has been sent' };
  }

  async resetPassword(token: string, newPassword: string) {
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { token: hashedToken },
    });

    if (!resetRecord || resetRecord.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Token reset đã chứng minh danh tính; chưa có tenant → bypass có kiểm soát
    await this.tenantContext.runWithoutTenant(() =>
      this.prisma.user.update({
        where: { id: resetRecord.userId },
        data: { password: hashedPassword },
      }),
    );

    // Xóa token đã dùng + đăng xuất mọi phiên cũ
    await this.prisma.passwordResetToken.delete({
      where: { id: resetRecord.id },
    });
    await this.prisma.refreshToken.deleteMany({
      where: { userId: resetRecord.userId },
    });

    return { message: 'Password reset successfully' };
  }
}
