import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { UserRole } from '@prisma/client';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateUserStatusDto {
  @IsIn(['active', 'suspended'])
  status!: 'active' | 'suspended';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateUserRolesDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(UserRole, { each: true })
  roles!: UserRole[];
}

export class VerifyAgentDto {
  @IsIn(['verified', 'rejected'])
  status!: 'verified' | 'rejected';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateCategoryDto {
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  @Matches(/^[a-z0-9-]+$/)
  slug!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  nameEn!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  nameUr!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  nameEn?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  nameUr?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpsertFeatureFlagDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  description?: string;
}
