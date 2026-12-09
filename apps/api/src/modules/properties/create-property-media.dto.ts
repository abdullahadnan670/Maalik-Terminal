import { IsIn, IsInt, Max, Min } from 'class-validator';
import {
  PROPERTY_MEDIA_ALLOWED_TYPES,
  PROPERTY_MEDIA_MAX_BYTES,
} from './property-media.constants';

export class CreatePropertyMediaDto {
  @IsIn(PROPERTY_MEDIA_ALLOWED_TYPES)
  contentType!: (typeof PROPERTY_MEDIA_ALLOWED_TYPES)[number];

  @IsInt()
  @Min(1)
  @Max(PROPERTY_MEDIA_MAX_BYTES)
  sizeBytes!: number;

  @IsInt()
  @Min(0)
  @Max(14)
  order!: number;
}
