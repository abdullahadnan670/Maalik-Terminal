import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators';
import { InsightsService } from './insights.service';

@Controller('insights')
@ApiTags('Price Insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('prices')
  @Public()
  getSectorPrices() {
    return this.insights.getSectorPriceInsights();
  }

  @Get('properties/:id/price-history')
  @Public()
  getPropertyPriceHistory(@Param('id', ParseUUIDPipe) id: string) {
    return this.insights.getPropertyPriceHistory(id);
  }
}
