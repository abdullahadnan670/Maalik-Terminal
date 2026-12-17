import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  ProviderVerificationStatus,
  QuoteStatus,
  ServiceRequestStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  assertBookingTransition,
  assertCanReschedule,
} from './booking-state-machine';
import {
  AcceptQuoteDto,
  CancelBookingDto,
  CreateQuoteDto,
  CreateReviewDto,
  RescheduleBookingDto,
} from './bookings.dto';

function matchesArea(serviceAreas: string[], areaName: string): boolean {
  if (serviceAreas.length === 0) return true;
  const target = areaName.trim().toLowerCase();
  return serviceAreas.some((a) => a.trim().toLowerCase() === target);
}

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async createQuote(
    userId: string,
    serviceRequestId: string,
    dto: CreateQuoteDto,
  ) {
    const validUntil = new Date(dto.validUntil);
    if (validUntil.getTime() <= Date.now()) {
      throw new BadRequestException('Quote validUntil must be in the future');
    }

    const provider = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        businessName: true,
        verificationStatus: true,
        categories: true,
        serviceAreas: true,
      },
    });
    if (
      !provider ||
      provider.verificationStatus !== ProviderVerificationStatus.verified
    ) {
      throw new ForbiddenException(
        'Only verified service providers can submit quotes',
      );
    }

    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: serviceRequestId },
      select: {
        id: true,
        userId: true,
        areaName: true,
        status: true,
        category: { select: { slug: true } },
      },
    });
    if (!request) throw new NotFoundException('Service request not found');
    if (request.userId === userId) {
      throw new BadRequestException('You cannot quote your own request');
    }
    if (
      request.status !== ServiceRequestStatus.open &&
      request.status !== ServiceRequestStatus.quoted
    ) {
      throw new ConflictException('This request is no longer accepting quotes');
    }
    if (
      !provider.categories.includes(request.category.slug) ||
      !matchesArea(provider.serviceAreas, request.areaName)
    ) {
      throw new ForbiddenException(
        'You do not match this request category or service area',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const quote = await tx.quote.upsert({
        where: {
          serviceRequestId_providerProfileId: {
            serviceRequestId: request.id,
            providerProfileId: provider.id,
          },
        },
        create: {
          serviceRequestId: request.id,
          providerProfileId: provider.id,
          pricePkr: dto.pricePkr,
          message: dto.message,
          validUntil,
          status: QuoteStatus.pending,
        },
        update: {
          pricePkr: dto.pricePkr,
          message: dto.message,
          validUntil,
          status: QuoteStatus.pending,
        },
        select: {
          id: true,
          serviceRequestId: true,
          providerProfileId: true,
          pricePkr: true,
          message: true,
          validUntil: true,
          status: true,
          createdAt: true,
        },
      });

      if (request.status === ServiceRequestStatus.open) {
        await tx.serviceRequest.update({
          where: { id: request.id },
          data: { status: ServiceRequestStatus.quoted },
        });
      }

      await tx.notification.create({
        data: {
          userId: request.userId,
          type: 'quote.received',
          title: `New quote from ${provider.businessName}`,
          body: `PKR ${dto.pricePkr.toLocaleString('en-PK')} — ${dto.message.slice(0, 180)}`,
          entityType: 'service_request',
          entityId: request.id,
        },
      });

      return quote;
    });
  }

  async listQuotesForRequest(userId: string, serviceRequestId: string) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: serviceRequestId },
      select: { id: true, userId: true },
    });
    if (!request) throw new NotFoundException('Service request not found');

    if (request.userId === userId) {
      return this.prisma.quote.findMany({
        where: { serviceRequestId },
        orderBy: [{ pricePkr: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          pricePkr: true,
          message: true,
          validUntil: true,
          status: true,
          createdAt: true,
          providerProfile: {
            select: {
              id: true,
              businessName: true,
              ratingAvg: true,
              ratingCount: true,
            },
          },
        },
      });
    }

    const provider = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!provider) {
      throw new ForbiddenException('You cannot view quotes for this request');
    }
    return this.prisma.quote.findMany({
      where: { serviceRequestId, providerProfileId: provider.id },
      select: {
        id: true,
        pricePkr: true,
        message: true,
        validUntil: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async acceptQuote(userId: string, quoteId: string, dto: AcceptQuoteDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('Scheduled time must be in the future');
    }

    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      select: {
        id: true,
        serviceRequestId: true,
        providerProfileId: true,
        status: true,
        validUntil: true,
        providerProfile: { select: { userId: true } },
        serviceRequest: {
          select: { id: true, userId: true, status: true },
        },
      },
    });
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.serviceRequest.userId !== userId) {
      throw new ForbiddenException('Only the request owner can accept a quote');
    }
    if (quote.status !== QuoteStatus.pending) {
      throw new ConflictException('Only pending quotes can be accepted');
    }
    if (quote.validUntil.getTime() <= Date.now()) {
      throw new ConflictException('This quote has expired');
    }
    if (
      quote.serviceRequest.status !== ServiceRequestStatus.open &&
      quote.serviceRequest.status !== ServiceRequestStatus.quoted
    ) {
      throw new ConflictException('This service request is already booked');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.quote.update({
        where: { id: quote.id },
        data: { status: QuoteStatus.accepted },
      });
      await tx.quote.updateMany({
        where: {
          serviceRequestId: quote.serviceRequestId,
          id: { not: quote.id },
          status: QuoteStatus.pending,
        },
        data: { status: QuoteStatus.rejected },
      });
      await tx.serviceRequest.update({
        where: { id: quote.serviceRequestId },
        data: { status: ServiceRequestStatus.booked },
      });
      const booking = await tx.booking.create({
        data: {
          serviceRequestId: quote.serviceRequestId,
          quoteId: quote.id,
          scheduledAt,
          status: BookingStatus.scheduled,
        },
        select: {
          id: true,
          serviceRequestId: true,
          quoteId: true,
          scheduledAt: true,
          status: true,
          createdAt: true,
        },
      });
      await tx.notification.create({
        data: {
          userId: quote.providerProfile.userId,
          type: 'booking.scheduled',
          title: 'Your quote was accepted',
          body: `Booking scheduled for ${scheduledAt.toISOString()}`,
          entityType: 'booking',
          entityId: booking.id,
        },
      });
      return booking;
    });
  }

  async listMyBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: {
        OR: [
          { serviceRequest: { userId } },
          { quote: { providerProfile: { userId } } },
        ],
      },
      orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }],
      take: 30,
      select: {
        id: true,
        scheduledAt: true,
        status: true,
        completedAt: true,
        cancelledAt: true,
        cancellationReason: true,
        quote: {
          select: {
            id: true,
            pricePkr: true,
            providerProfile: {
              select: { id: true, userId: true, businessName: true },
            },
          },
        },
        serviceRequest: {
          select: {
            id: true,
            userId: true,
            areaName: true,
            address: true,
            description: true,
            category: { select: { slug: true, nameEn: true, nameUr: true } },
          },
        },
      },
    });
  }

  private async getBookingForParticipant(userId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        serviceRequestId: true,
        status: true,
        scheduledAt: true,
        serviceRequest: { select: { userId: true } },
        quote: { select: { providerProfile: { select: { userId: true } } } },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    const isOwner = booking.serviceRequest.userId === userId;
    const isProvider = booking.quote.providerProfile.userId === userId;
    if (!isOwner && !isProvider) {
      throw new ForbiddenException(
        'Only booking participants can manage this booking',
      );
    }
    return { booking, isOwner, isProvider };
  }

  async reschedule(
    userId: string,
    bookingId: string,
    dto: RescheduleBookingDto,
  ) {
    const newDate = new Date(dto.scheduledAt);
    if (newDate.getTime() <= Date.now()) {
      throw new BadRequestException('New scheduled time must be in the future');
    }
    const { booking } = await this.getBookingForParticipant(userId, bookingId);
    assertCanReschedule(booking.status);

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { scheduledAt: newDate },
      select: { id: true, scheduledAt: true, status: true },
    });
  }

  async start(userId: string, bookingId: string) {
    const { booking, isProvider } = await this.getBookingForParticipant(
      userId,
      bookingId,
    );
    if (!isProvider) {
      throw new ForbiddenException(
        'Only the assigned provider can start a booking',
      );
    }
    assertBookingTransition(booking.status, BookingStatus.in_progress);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.in_progress },
        select: { id: true, status: true },
      });
      await tx.serviceRequest.update({
        where: { id: booking.serviceRequestId },
        data: { status: ServiceRequestStatus.in_progress },
      });
      return updated;
    });
  }

  async complete(userId: string, bookingId: string) {
    const { booking, isProvider } = await this.getBookingForParticipant(
      userId,
      bookingId,
    );
    if (!isProvider) {
      throw new ForbiddenException(
        'Only the assigned provider can complete a booking',
      );
    }
    assertBookingTransition(booking.status, BookingStatus.completed);

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.completed, completedAt: now },
        select: { id: true, status: true, completedAt: true },
      });
      await tx.serviceRequest.update({
        where: { id: booking.serviceRequestId },
        data: { status: ServiceRequestStatus.completed },
      });
      return updated;
    });
  }

  async cancel(userId: string, bookingId: string, dto: CancelBookingDto) {
    const { booking } = await this.getBookingForParticipant(userId, bookingId);
    assertBookingTransition(booking.status, BookingStatus.cancelled);

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.cancelled,
          cancelledAt: now,
          cancellationReason: dto.reason ?? null,
        },
        select: {
          id: true,
          status: true,
          cancelledAt: true,
          cancellationReason: true,
        },
      });
      await tx.serviceRequest.update({
        where: { id: booking.serviceRequestId },
        data: { status: ServiceRequestStatus.cancelled },
      });
      return updated;
    });
  }

  async createReview(userId: string, bookingId: string, dto: CreateReviewDto) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        review: { select: { id: true } },
        serviceRequest: { select: { userId: true } },
        quote: {
          select: {
            providerProfileId: true,
            providerProfile: { select: { userId: true } },
          },
        },
      },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.serviceRequest.userId !== userId) {
      throw new ForbiddenException(
        'Only the customer who booked this service can leave a review',
      );
    }
    if (booking.status !== BookingStatus.completed) {
      throw new ConflictException(
        'Reviews can only be submitted after booking completion',
      );
    }
    if (booking.review) {
      throw new ConflictException('A review has already been submitted');
    }

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: {
          bookingId: booking.id,
          reviewerId: userId,
          providerProfileId: booking.quote.providerProfileId,
          rating: dto.rating,
          comment: dto.comment ?? null,
        },
        select: {
          id: true,
          bookingId: true,
          providerProfileId: true,
          rating: true,
          comment: true,
          createdAt: true,
        },
      });

      const aggregate = await tx.review.aggregate({
        where: {
          providerProfileId: booking.quote.providerProfileId,
          status: 'published',
        },
        _avg: { rating: true },
        _count: { rating: true },
      });

      await tx.providerProfile.update({
        where: { id: booking.quote.providerProfileId },
        data: {
          ratingAvg: Number((aggregate._avg.rating ?? dto.rating).toFixed(2)),
          ratingCount: aggregate._count.rating,
        },
      });

      return review;
    });
  }

  listProviderReviews(providerProfileId: string) {
    return this.prisma.review.findMany({
      where: { providerProfileId, status: 'published' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 30,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        reviewer: { select: { name: true } },
      },
    });
  }
}
