import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const ALLOWED_REQUEST_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_REQUEST_PHOTO_BYTES = 10 * 1024 * 1024;

export class CreateServiceRequestPhotoUploadDto {
  @IsIn(ALLOWED_REQUEST_PHOTO_TYPES)
  contentType!: (typeof ALLOWED_REQUEST_PHOTO_TYPES)[number];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_REQUEST_PHOTO_BYTES)
  sizeBytes!: number;
}

export class CreateServiceRequestDto {
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  categorySlug!: string;

  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @Transform(trim)
  @IsString()
  @Length(10, 2000)
  description!: string;

  @Transform(trim)
  @IsString()
  @Length(5, 500)
  address!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80)
  areaName!: string;

  @IsDateString()
  preferredDate!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(100_000_000)
  budgetPkr?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  photoKeys?: string[];

  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  priceDropAlerts?: boolean;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(512)
  fcmToken?: string;
}
