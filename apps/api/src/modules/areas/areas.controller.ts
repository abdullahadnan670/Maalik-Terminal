import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AreasService } from './areas.service';
import { ListAreasQueryDto } from './list-areas-query.dto';

@Controller('areas')
@ApiTags('Areas')
@ApiBearerAuth()
export class AreasController {
  constructor(private readonly areasService: AreasService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  listActive(@Query() query: ListAreasQueryDto) {
    return this.areasService.listActive(query);
  }
}
