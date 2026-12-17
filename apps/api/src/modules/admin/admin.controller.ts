import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  UpdateUserRolesDto,
  UpdateUserStatusDto,
  UpsertFeatureFlagDto,
  VerifyAgentDto,
} from './admin.dto';
import { AdminService } from './admin.service';

@Controller('admin')
@ApiTags('Admin')
@ApiBearerAuth()
@Roles(UserRole.admin)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('users')
  listUsers(@Query() query: ListPropertiesQueryDto) {
    return this.admin.listUsers(query);
  }

  @Patch('users/:id/status')
  @HttpCode(HttpStatus.OK)
  updateUserStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.admin.updateUserStatus(actor.id, id, dto);
  }

  @Patch('users/:id/roles')
  @HttpCode(HttpStatus.OK)
  updateUserRoles(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRolesDto,
  ) {
    return this.admin.updateUserRoles(actor.id, id, dto);
  }

  @Get('agents/pending')
  listPendingAgents(@Query() query: ListPropertiesQueryDto) {
    return this.admin.listPendingAgents(query);
  }

  @Post('agents/:id/verify')
  @HttpCode(HttpStatus.OK)
  verifyAgent(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyAgentDto,
  ) {
    return this.admin.verifyAgent(actor.id, id, dto);
  }

  @Get('categories')
  listCategories() {
    return this.admin.listCategories();
  }

  @Post('categories')
  @HttpCode(HttpStatus.CREATED)
  createCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.admin.createCategory(actor.id, dto);
  }

  @Patch('categories/:id')
  @HttpCode(HttpStatus.OK)
  updateCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.admin.updateCategory(actor.id, id, dto);
  }

  @Get('feature-flags')
  listFeatureFlags() {
    return this.admin.listFeatureFlags();
  }

  @Put('feature-flags/:key')
  @HttpCode(HttpStatus.OK)
  upsertFeatureFlag(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('key') key: string,
    @Body() dto: UpsertFeatureFlagDto,
  ) {
    return this.admin.upsertFeatureFlag(actor.id, key, dto);
  }

  @Get('audit-logs')
  listAuditLogs(@Query() query: ListPropertiesQueryDto) {
    return this.admin.listAuditLogs(query);
  }

  @Get('analytics')
  getAnalytics() {
    return this.admin.getAnalytics();
  }
}
