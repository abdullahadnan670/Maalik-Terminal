import { ConflictException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';

const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.scheduled]: [
    BookingStatus.in_progress,
    BookingStatus.cancelled,
  ],
  [BookingStatus.in_progress]: [
    BookingStatus.completed,
    BookingStatus.cancelled,
  ],
  [BookingStatus.completed]: [],
  [BookingStatus.cancelled]: [],
};

export function assertBookingTransition(
  from: BookingStatus,
  to: BookingStatus,
): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ConflictException(
      `Invalid booking transition from "${from}" to "${to}"`,
    );
  }
}

export function assertCanReschedule(status: BookingStatus): void {
  if (status !== BookingStatus.scheduled) {
    throw new ConflictException(
      `Only scheduled bookings can be rescheduled (current status: "${status}")`,
    );
  }
}
