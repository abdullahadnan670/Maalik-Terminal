import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreatePropertyMediaDto } from './create-property-media.dto';
import { PropertyMediaService } from './property-media.service';
import { ReorderPropertyMediaDto } from './reorder-property-media.dto';

@Controller('properties')
@ApiTags('Property media')
@ApiBearerAuth()
export class PropertyMediaController {
  constructor(private readonly mediaService: PropertyMediaService) {}

  @Get(':propertyId/media')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ) {
    return this.mediaService.list(user.id, propertyId);
  }

  @Post(':propertyId/media')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiCreatedResponse({ description: 'Creates a private image upload URL' })
  createUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body() dto: CreatePropertyMediaDto,
  ) {
    return this.mediaService.createUpload(user.id, propertyId, dto);
  }

  @Patch(':propertyId/media/order')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Reorders the property images' })
  async reorder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body() dto: ReorderPropertyMediaDto,
  ) {
    await this.mediaService.reorder(user.id, propertyId, dto);
  }

  @Post(':propertyId/media/:mediaId/complete')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiAcceptedResponse({
    description: 'Queues the uploaded image for processing',
  })
  completeUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
  ) {
    return this.mediaService.completeUpload(user.id, propertyId, mediaId);
  }

  @Delete(':propertyId/media/:mediaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Deletes the property image' })
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
  ) {
    await this.mediaService.delete(user.id, propertyId, mediaId);
  }
}
