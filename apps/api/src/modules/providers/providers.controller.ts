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
import { Public } from '../auth/auth.decorators';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import {
  ApplyProviderDto,
  ListPublicProvidersQueryDto,
  VerifyProviderDto,
} from './providers.dto';
import { ProvidersService } from './providers.service';

@Controller()
@ApiTags('Providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Get('service-categories')
  @Public()
  listCategories() {
    return this.providers.listActiveCategories();
  }

  @Get('providers/public')
  @Public()
  listPublic(@Query() query: ListPublicProvidersQueryDto) {
    return this.providers.listPublic(query);
  }

  @Get('providers/public/:id')
  @Public()
  getPublic(@Param('id', ParseUUIDPipe) id: string) {
    return this.providers.getPublicById(id);
  }

  @Get('providers/me')
  @ApiBearerAuth()
  getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.providers.getMine(user.id);
  }

  @Get('providers/dashboard')
  @ApiBearerAuth()
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.providers.getDashboard(user.id);
  }

  @Post('providers/apply')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  apply(@CurrentUser() user: AuthenticatedUser, @Body() dto: ApplyProviderDto) {
    return this.providers.apply(user.id, dto);
  }

  @Get('providers/moderation/pending')
  @ApiBearerAuth()
  @Roles(UserRole.moderator, UserRole.admin)
  listPending() {
    return this.providers.listPendingForModeration();
  }

  @Post('providers/moderation/:id/verify')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.moderator, UserRole.admin)
  verify(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyProviderDto,
  ) {
    return this.providers.verifyProvider(actor.id, id, dto);
  }
}
