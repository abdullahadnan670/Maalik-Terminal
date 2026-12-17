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
import { CreateReportDto } from './create-report.dto';
import { ListReportsQueryDto } from './list-reports-query.dto';
import { ReportsService } from './reports.service';
import { ReviewReportDto } from './review-report.dto';

@Controller('reports')
@ApiTags('Reports')
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReportDto) {
    return this.reports.create(user.id, dto);
  }

  @Get()
  @Roles(UserRole.moderator, UserRole.admin)
  list(@Query() query: ListReportsQueryDto) {
    return this.reports.list(query);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.moderator, UserRole.admin)
  review(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewReportDto,
  ) {
    return this.reports.review(user.id, id, dto);
  }
}
