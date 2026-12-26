import { EventsGateway } from '../gateway/events.gateway';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { InviteUserDto } from './dto/invite-user.dto';
import { TenantContext } from '../tenant/tenant-context.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';

/** Người đang thao tác (request.user sau JwtStrategy). */
export interface Actor {
  id: number;
  role: string;
  tenantName?: string;
}

const MEMBER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  avatar: true,
  isActive: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private tenantContext: TenantContext,
    private mailService: MailService,
    private eventsGateway: EventsGateway,
  ) {}

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        tenantId: true,
        isPlatformAdmin: true,
      },
    });
  }

  /** User + trạng thái tenant cho JwtStrategy (gọi trong runWithoutTenant). */
  async findAuthUser(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        tenantId: true,
        isPlatformAdmin: true,
        tenant: { select: { id: true, name: true, isActive: true } },
      },
    });
  }

  // ─── GET PROFILE ──────────────────────────────────
  async getProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        isPlatformAdmin: true,
        createdAt: true,
        tenant: { select: { id: true, name: true, slug: true, plan: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  // ─── UPDATE PROFILE ───────────────────────────────
  async updateProfile(userId: number, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name: dto.name },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
      },
    });
  }

  // ─── UPDATE AVATAR ────────────────────────────────
  async updateAvatar(userId: number, avatarUrl: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatar: avatarUrl },
      select: { id: true, name: true, email: true, role: true, avatar: true },
    });
  }

  // ─── CHANGE PASSWORD ──────────────────────────────
  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Verify current password
    const isMatch = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isMatch)
      throw new UnauthorizedException('Current password is incorrect');

    // Hash new password
    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { message: 'Password changed successfully' };
  }

  // ═══════════════ TEAM MEMBERS (Phase C) ═══════════════
  // Mọi query dưới đây tự lọc theo tenant hiện tại (extension) → không thể
  // liệt kê / sửa nhân viên của công ty khác (404).

  async listMembers() {
    return this.prisma.user.findMany({
      select: MEMBER_SELECT,
      orderBy: [{ role: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * Luồng mời tối thiểu: SUPER_ADMIN hoặc ADMIN tạo tài khoản cho nhân viên
   * trong tenant của mình. ADMIN chỉ tạo được STAFF; không ai tạo SUPER_ADMIN.
   */
  async inviteMember(dto: InviteUserDto, actor: Actor) {
    const role = dto.role ?? 'STAFF';
    if (actor.role === 'ADMIN' && role !== 'STAFF') {
      throw new ForbiddenException('ADMIN can only invite STAFF members');
    }

    const email = dto.email.trim().toLowerCase();

    // Email unique toàn cục (một email chỉ thuộc một công ty) → phải kiểm
    // tra trên toàn hệ thống, bằng bypass có kiểm soát.
    const taken = await this.tenantContext.runWithoutTenant(() =>
      this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true },
      }),
    );
    if (taken) throw new ConflictException('Email already exists');

    let member: Prisma.UserGetPayload<{ select: typeof MEMBER_SELECT }>;
    try {
      member = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          password: await bcrypt.hash(dto.password, 10),
          role,
        }, // tenantId do extension gán = tenant của người mời
        select: MEMBER_SELECT,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Email already exists');
      }
      throw e;
    }

    this.mailService
      .sendWelcomeEmail(member.name, member.email, actor.tenantName, role)
      .catch(() => {});

    return member;
  }

  /**
   * Khoá / mở khoá nhân viên. Không tự khoá mình; ADMIN chỉ đổi được STAFF;
   * không ai khoá SUPER_ADMIN (chủ công ty). Khoá → thu hồi mọi refresh token,
   * và JwtStrategy chặn access token ngay ở request kế tiếp.
   */
  async setMemberStatus(id: number, isActive: boolean, actor: Actor) {
    if (id === actor.id) {
      throw new ForbiddenException('You cannot change your own status');
    }

    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');

    if (target.role === 'SUPER_ADMIN') {
      throw new ForbiddenException('The company owner cannot be deactivated');
    }
    if (actor.role === 'ADMIN' && target.role !== 'STAFF') {
      throw new ForbiddenException('ADMIN can only manage STAFF members');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive },
      select: MEMBER_SELECT,
    });

    if (!isActive) {
      await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
      // Ngắt realtime ngay, không đợi token hết hạn
      this.eventsGateway.disconnectUser(id);
    }

    return updated;
  }
}
