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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import {
  CreateVerificationUploadDto,
  ListVerificationDocumentsQueryDto,
  ReviewVerificationDocumentDto,
} from './verification.dto';
import { VerificationService } from './verification.service';

@Controller('verification')
@ApiTags('Verification')
@ApiBearerAuth()
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Get('documents')
  listOwn(@CurrentUser() user: AuthenticatedUser) {
    return this.verification.listOwnDocuments(user.id);
  }

  @Post('documents')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  createUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateVerificationUploadDto,
  ) {
    return this.verification.createUpload(user.id, dto);
  }

  @Post('documents/:id/complete')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  completeUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.verification.completeUpload(user.id, id);
  }

  @Get('moderation/documents')
  @Roles(UserRole.moderator, UserRole.admin)
  listForModeration(@Query() query: ListVerificationDocumentsQueryDto) {
    return this.verification.listForModeration(query);
  }

  @Post('moderation/documents/:id/signed-url')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.moderator, UserRole.admin)
  getSignedViewUrl(
    @CurrentUser() moderator: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.verification.getSignedViewUrl(moderator.id, id);
  }

  @Post('moderation/documents/:id/review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.moderator, UserRole.admin)
  reviewDocument(
    @CurrentUser() moderator: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewVerificationDocumentDto,
  ) {
    return this.verification.reviewDocument(moderator.id, id, dto);
  }
}
