import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt.guard';
import { PlatformAdminGuard } from '../guards/platform-admin.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PlatformService } from './platform.service';
import type { PlatformActor } from './platform.service';
import { UpdateTenantStatusDto } from './dto/update-tenant-status.dto';

@ApiTags('Platform Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
@Controller('platform')
export class PlatformController {
  constructor(private platformService: PlatformService) {}

  @Get('tenants')
  @ApiOperation({ summary: 'List all companies (platform admin only)' })
  listTenants() {
    return this.platformService.listTenants();
  }

  @Patch('tenants/:id/status')
  @ApiOperation({ summary: 'Suspend / reactivate a company' })
  setTenantStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTenantStatusDto,
    @CurrentUser() user: PlatformActor,
  ) {
    return this.platformService.setTenantStatus(id, dto.isActive, user);
  }
}
