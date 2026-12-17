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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import {
  CreateServiceRequestDto,
  CreateServiceRequestPhotoUploadDto,
  UpdateNotificationPreferencesDto,
} from './service-requests.dto';
import { ServiceRequestsService } from './service-requests.service';

@Controller()
@ApiTags('Service requests')
@ApiBearerAuth()
export class ServiceRequestsController {
  constructor(private readonly serviceRequests: ServiceRequestsService) {}

  @Post('service-requests/upload-url')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  createPhotoUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateServiceRequestPhotoUploadDto,
  ) {
    return this.serviceRequests.createPhotoUploadUrl(user.id, dto);
  }

  @Post('service-requests')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateServiceRequestDto,
  ) {
    return this.serviceRequests.create(user.id, dto);
  }

  @Get('service-requests/mine')
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPropertiesQueryDto,
  ) {
    return this.serviceRequests.listMine(user.id, query);
  }

  @Get('service-requests/matching')
  listMatching(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPropertiesQueryDto,
  ) {
    return this.serviceRequests.listMatchingForProvider(user.id, query);
  }

  @Get('service-requests/:id')
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.serviceRequests.getById(user.id, id);
  }

  @Get('notifications')
  listNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.serviceRequests.listNotifications(user.id);
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.serviceRequests.markNotificationRead(user.id, id);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.serviceRequests.markAllNotificationsRead(user.id);
  }

  @Get('notifications/preferences')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.serviceRequests.getNotificationPreferences(user.id);
  }

  @Patch('notifications/preferences')
  @HttpCode(HttpStatus.OK)
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.serviceRequests.updateNotificationPreferences(user.id, dto);
  }
}
