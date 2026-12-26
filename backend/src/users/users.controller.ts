import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  ParseIntPipe,
  Body,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import type { Actor } from './users.service';
import { JwtAuthGuard } from '../guards/jwt.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateMemberStatusDto } from './dto/update-member-status.dto';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { TenantContext } from '../tenant/tenant-context.service';
import { tenantFolder } from '../upload/upload.service';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(
    private usersService: UsersService,
    private tenantContext: TenantContext,
  ) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get current user profile' })
  getProfile(@CurrentUser() user: Actor) {
    return this.usersService.getProfile(user.id);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update name' })
  updateProfile(@CurrentUser() user: Actor, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Patch('avatar')
  @ApiOperation({ summary: 'Upload avatar' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024 } }),
  )
  async updateAvatar(
    @CurrentUser() user: Actor,
    @UploadedFile() file: Express.Multer.File,
  ) {
    // Upload lên Cloudinary
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: tenantFolder(
              this.tenantContext.requireTenantId(),
              'avatars',
            ),
            width: 200,
            height: 200,
            crop: 'fill',
          },
          (error, result) =>
            error || !result
              ? reject(new Error(error?.message ?? 'Upload failed'))
              : resolve(result),
        )
        .end(file.buffer);
    });

    return this.usersService.updateAvatar(user.id, result.secure_url);
  }

  @Patch('password')
  @ApiOperation({ summary: 'Change password' })
  changePassword(@CurrentUser() user: Actor, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(user.id, dto);
  }

  // ─── TEAM MEMBERS (trong tenant hiện tại) ─────────
  @Get()
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'List members of my company' })
  listMembers() {
    return this.usersService.listMembers();
  }

  @Post()
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({
    summary:
      'Invite (create) a member in my company — ADMIN may only add STAFF',
  })
  inviteMember(@Body() dto: InviteUserDto, @CurrentUser() user: Actor) {
    return this.usersService.inviteMember(dto, user);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Activate / deactivate a member of my company' })
  setMemberStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMemberStatusDto,
    @CurrentUser() user: Actor,
  ) {
    return this.usersService.setMemberStatus(id, dto.isActive, user);
  }
}
