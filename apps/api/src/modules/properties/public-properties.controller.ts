import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.decorators';
import { ListPropertiesQueryDto } from './list-properties-query.dto';
import { PublicPropertiesService } from './public-properties.service';
import { SearchPropertiesQueryDto } from './search-properties-query.dto';

@Controller('properties/public')
@Public()
@ApiTags('Public properties')
export class PublicPropertiesController {
  constructor(private readonly properties: PublicPropertiesService) {}

  @Get('sitemap')
  @ApiOkResponse({ description: 'Lists active property URLs for the sitemap' })
  listForSitemap(@Query() query: ListPropertiesQueryDto) {
    return this.properties.listForSitemap(query);
  }

  @Get('search')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Searches published properties with filters' })
  searchPublished(@Query() query: SearchPropertiesQueryDto) {
    return this.properties.searchPublished(query);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Returns a published property detail page' })
  getPublished(@Param('id', ParseUUIDPipe) propertyId: string) {
    return this.properties.getPublished(propertyId);
  }

  @Post(':id/contact')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Reveals the contact phone for a property' })
  revealContact(@Param('id', ParseUUIDPipe) propertyId: string) {
    return this.properties.revealContact(propertyId);
  }
}
