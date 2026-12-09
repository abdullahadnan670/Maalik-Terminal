import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsUUID,
} from 'class-validator';
import { PROPERTY_MEDIA_MAX_COUNT } from './property-media.constants';

export class ReorderPropertyMediaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PROPERTY_MEDIA_MAX_COUNT)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  mediaIds!: string[];
}
