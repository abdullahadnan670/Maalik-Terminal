import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  BookingStatus,
  QuoteStatus,
  ServiceRequestStatus,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import {
  assertBookingTransition,
  assertCanReschedule,
} from './booking-state-machine';
import { BookingsService } from './bookings.service';

describe('Booking state machine & BookingsService', () => {
  it('permits valid booking transitions and rejects all invalid transitions', () => {
    expect(() =>
      assertBookingTransition(
        BookingStatus.scheduled,
        BookingStatus.in_progress,
      ),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition(
        BookingStatus.in_progress,
        BookingStatus.completed,
      ),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition(BookingStatus.scheduled, BookingStatus.cancelled),
    ).not.toThrow();
    expect(() =>
      assertBookingTransition(
        BookingStatus.in_progress,
        BookingStatus.cancelled,
      ),
    ).not.toThrow();

    // Invalid transitions
    expect(() =>
      assertBookingTransition(BookingStatus.scheduled, BookingStatus.completed),
    ).toThrow(ConflictException);
    expect(() =>
      assertBookingTransition(BookingStatus.completed, BookingStatus.cancelled),
    ).toThrow(ConflictException);
    expect(() =>
      assertBookingTransition(
        BookingStatus.completed,
        BookingStatus.in_progress,
      ),
    ).toThrow(ConflictException);
    expect(() =>
      assertBookingTransition(
        BookingStatus.cancelled,
        BookingStatus.in_progress,
      ),
    ).toThrow(ConflictException);
    expect(() =>
      assertBookingTransition(BookingStatus.cancelled, BookingStatus.completed),
    ).toThrow(ConflictException);
  });

  it('allows rescheduling only when booking is scheduled', () => {
    expect(() => assertCanReschedule(BookingStatus.scheduled)).not.toThrow();
    expect(() => assertCanReschedule(BookingStatus.in_progress)).toThrow(
      ConflictException,
    );
    expect(() => assertCanReschedule(BookingStatus.completed)).toThrow(
      ConflictException,
    );
    expect(() => assertCanReschedule(BookingStatus.cancelled)).toThrow(
      ConflictException,
    );
  });

  it('rejects accepting an expired quote', async () => {
    const prisma = {
      quote: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'q1',
          serviceRequestId: 'req-1',
          providerProfileId: 'prov-1',
          status: QuoteStatus.pending,
          validUntil: new Date(Date.now() - 60_000),
          providerProfile: { userId: 'prov-user' },
          serviceRequest: {
            id: 'req-1',
            userId: 'owner-1',
            status: ServiceRequestStatus.quoted,
          },
        }),
      },
    };
    const service = new BookingsService(prisma as unknown as PrismaService);

    await expect(
      service.acceptQuote('owner-1', 'q1', {
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects non-provider from starting a booking and rejects completing a scheduled booking', async () => {
    const prisma = {
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'b1',
          serviceRequestId: 'req-1',
          status: BookingStatus.scheduled,
          scheduledAt: new Date(Date.now() + 3600_000),
          serviceRequest: { userId: 'owner-1' },
          quote: { providerProfile: { userId: 'prov-user' } },
        }),
      },
    };
    const service = new BookingsService(prisma as unknown as PrismaService);

    await expect(service.start('owner-1', 'b1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.complete('prov-user', 'b1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('enforces one review per completed booking by the booking customer and updates provider rating', async () => {
    const tx = {
      review: {
        create: jest.fn().mockResolvedValue({
          id: 'rev-1',
          bookingId: 'b1',
          providerProfileId: 'prov-1',
          rating: 5,
          comment: 'Prompt and clean work',
          createdAt: new Date(),
        }),
        aggregate: jest.fn().mockResolvedValue({
          _avg: { rating: 4.5 },
          _count: { rating: 2 },
        }),
      },
      providerProfile: { update: jest.fn() },
    };
    const prisma = {
      booking: { findUnique: jest.fn() },
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const service = new BookingsService(prisma as unknown as PrismaService);

    // Non-participant rejected
    prisma.booking.findUnique.mockResolvedValueOnce({
      id: 'b1',
      status: BookingStatus.completed,
      review: null,
      serviceRequest: { userId: 'owner-1' },
      quote: {
        providerProfileId: 'prov-1',
        providerProfile: { userId: 'prov-user' },
      },
    });
    await expect(
      service.createReview('stranger', 'b1', { rating: 5 }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Duplicate review rejected
    prisma.booking.findUnique.mockResolvedValueOnce({
      id: 'b1',
      status: BookingStatus.completed,
      review: { id: 'existing-rev' },
      serviceRequest: { userId: 'owner-1' },
      quote: {
        providerProfileId: 'prov-1',
        providerProfile: { userId: 'prov-user' },
      },
    });
    await expect(
      service.createReview('owner-1', 'b1', { rating: 5 }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Valid review creates review and updates ratingAvg/ratingCount
    prisma.booking.findUnique.mockResolvedValueOnce({
      id: 'b1',
      status: BookingStatus.completed,
      review: null,
      serviceRequest: { userId: 'owner-1' },
      quote: {
        providerProfileId: 'prov-1',
        providerProfile: { userId: 'prov-user' },
      },
    });
    const review = await service.createReview('owner-1', 'b1', {
      rating: 5,
      comment: 'Prompt and clean work',
    });
    expect(review.rating).toBe(5);
    expect(tx.providerProfile.update).toHaveBeenCalledWith({
      where: { id: 'prov-1' },
      data: { ratingAvg: 4.5, ratingCount: 2 },
    });
  });
});
