import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  VerificationDocumentStatus,
  VerificationDocumentType,
} from '@prisma/client';

export const ALLOWED_VERIFICATION_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_VERIFICATION_DOC_BYTES = 10 * 1024 * 1024;

export class CreateVerificationUploadDto {
  @IsEnum(VerificationDocumentType)
  type!: VerificationDocumentType;

  @IsIn(ALLOWED_VERIFICATION_CONTENT_TYPES)
  contentType!: (typeof ALLOWED_VERIFICATION_CONTENT_TYPES)[number];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_VERIFICATION_DOC_BYTES)
  sizeBytes!: number;
}

export class ReviewVerificationDocumentDto {
  @IsIn(['approved', 'rejected'])
  status!: 'approved' | 'rejected';

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  reviewNote?: string;
}

export class ListVerificationDocumentsQueryDto {
  @IsOptional()
  @IsEnum(VerificationDocumentStatus)
  status?: VerificationDocumentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
