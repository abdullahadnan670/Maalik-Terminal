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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.decorators';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  AcceptQuoteDto,
  CancelBookingDto,
  CreateQuoteDto,
  CreateReviewDto,
  RescheduleBookingDto,
} from './bookings.dto';
import { BookingsService } from './bookings.service';

@Controller()
@ApiTags('Quotes & Bookings')
@ApiBearerAuth()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('service-requests/:id/quotes')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  createQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateQuoteDto,
  ) {
    return this.bookings.createQuote(user.id, id, dto);
  }

  @Get('service-requests/:id/quotes')
  listQuotes(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookings.listQuotesForRequest(user.id, id);
  }

  @Post('quotes/:id/accept')
  @HttpCode(HttpStatus.CREATED)
  acceptQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptQuoteDto,
  ) {
    return this.bookings.acceptQuote(user.id, id, dto);
  }

  @Get('bookings/mine')
  listMyBookings(@CurrentUser() user: AuthenticatedUser) {
    return this.bookings.listMyBookings(user.id);
  }

  @Patch('bookings/:id/reschedule')
  @HttpCode(HttpStatus.OK)
  reschedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleBookingDto,
  ) {
    return this.bookings.reschedule(user.id, id, dto);
  }

  @Post('bookings/:id/start')
  @HttpCode(HttpStatus.OK)
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookings.start(user.id, id);
  }

  @Post('bookings/:id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookings.complete(user.id, id);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookings.cancel(user.id, id, dto);
  }

  @Post('bookings/:id/review')
  @HttpCode(HttpStatus.CREATED)
  createReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.bookings.createReview(user.id, id, dto);
  }

  @Get('providers/public/:id/reviews')
  @Public()
  listProviderReviews(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.listProviderReviews(id);
  }
}
