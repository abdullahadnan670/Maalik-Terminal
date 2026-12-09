import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { ListModerationPropertiesQueryDto } from './list-moderation-properties-query.dto';
import { ModerationService } from './moderation.service';
import { RejectPropertyDto } from './reject-property.dto';

@Controller('admin/moderation/properties')
@ApiTags('Property moderation')
@ApiBearerAuth()
@Roles(UserRole.admin, UserRole.moderator)
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get()
  @ApiOkResponse({ description: 'Lists pending properties for review' })
  listPending(@Query() query: ListModerationPropertiesQueryDto) {
    return this.moderationService.listPending(query);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Approves a pending property' })
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) propertyId: string,
  ) {
    return this.moderationService.approve(user.id, propertyId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Rejects a pending property with a reason' })
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) propertyId: string,
    @Body() dto: RejectPropertyDto,
  ) {
    return this.moderationService.reject(user.id, propertyId, dto.reason);
  }
}
