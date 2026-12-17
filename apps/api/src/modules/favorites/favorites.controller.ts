import {
  Controller,
  Delete,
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
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import { FavoriteStatusQueryDto } from './favorite-status-query.dto';
import { FavoritesService } from './favorites.service';

@Controller('favorites')
@ApiTags('Favorites')
@ApiBearerAuth()
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPropertiesQueryDto,
  ) {
    return this.favorites.list(user.id, query);
  }

  @Get('status')
  getStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: FavoriteStatusQueryDto,
  ) {
    return this.favorites.getStatus(user.id, query.propertyIds);
  }

  @Post(':propertyId')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  add(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ) {
    return this.favorites.add(user.id, propertyId);
  }

  @Delete(':propertyId')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ) {
    return this.favorites.remove(user.id, propertyId);
  }
}
