import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  PropertyAreaUnit,
  PropertyPurpose,
  PropertyType,
} from '@prisma/client';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimStrings(value: unknown): unknown {
  return Array.isArray(value) ? value.map(trimString) : value;
}

export class CreatePropertyDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(PropertyPurpose)
  purpose?: PropertyPurpose;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(PropertyType)
  type?: PropertyType;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }) => trimString(value as unknown))
  @IsString()
  @Length(5, 120)
  title?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }) => trimString(value as unknown))
  @IsString()
  @Length(10, 5000)
  description?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2_000_000_000)
  pricePkr?: number;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99_999_999.99)
  areaValue?: number;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(PropertyAreaUnit)
  areaUnit?: PropertyAreaUnit;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  areaId?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(99)
  bedrooms?: number;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(99)
  bathrooms?: number;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  furnished?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }) => trimStrings(value as unknown))
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  amenities?: string[];

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }) => trimString(value as unknown))
  @IsString()
  @MaxLength(500)
  address?: string;
}
