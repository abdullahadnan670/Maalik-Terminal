import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateQuoteDto {
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(100_000_000)
  pricePkr!: number;

  @Transform(trim)
  @IsString()
  @Length(5, 1000)
  message!: string;

  @IsDateString()
  validUntil!: string;
}

export class AcceptQuoteDto {
  @IsDateString()
  scheduledAt!: string;
}

export class RescheduleBookingDto {
  @IsDateString()
  scheduledAt!: string;
}

export class CancelBookingDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateReviewDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
