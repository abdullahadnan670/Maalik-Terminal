import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { PropertyPurpose, PropertyType } from '@prisma/client';

export enum PropertySearchSort {
  newest = 'newest',
  priceAsc = 'price_asc',
  priceDesc = 'price_desc',
}

function toNumber(value: unknown): unknown {
  if (typeof value !== 'string' || value.trim() === '') return value;
  return Number(value);
}

function toBoolean(value: unknown): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

function toAmenities(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((amenity) => amenity.trim())
      .filter(Boolean);
  }
  return value;
}

function trim(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class SearchPropertiesQueryDto {
  @IsOptional()
  @IsEnum(PropertyPurpose)
  purpose?: PropertyPurpose;

  @IsOptional()
  @IsEnum(PropertyType)
  type?: PropertyType;

  @IsOptional()
  @Transform(({ value }) => trim(value as unknown))
  @IsString()
  @Length(1, 100)
  area?: string;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  minPrice?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsInt()
  @Min(1)
  @Max(2_000_000_000)
  maxPrice?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsInt()
  @Min(0)
  @Max(99)
  minBedrooms?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsInt()
  @Min(0)
  @Max(99)
  minBathrooms?: number;

  @IsOptional()
  @Transform(({ value }) => toBoolean(value as unknown))
  @IsBoolean()
  furnished?: boolean;

  @IsOptional()
  @Transform(({ value }) => toAmenities(value as unknown))
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  amenities?: string[];

  @IsOptional()
  @IsEnum(PropertySearchSort)
  sort?: PropertySearchSort;

  @IsOptional()
  @IsUUID()
  cursor?: string;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsNumber()
  @Min(-90)
  @Max(90)
  minLatitude?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsNumber()
  @Min(-90)
  @Max(90)
  maxLatitude?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsNumber()
  @Min(-180)
  @Max(180)
  minLongitude?: number;

  @IsOptional()
  @Transform(({ value }) => toNumber(value as unknown))
  @IsNumber()
  @Min(-180)
  @Max(180)
  maxLongitude?: number;
}
