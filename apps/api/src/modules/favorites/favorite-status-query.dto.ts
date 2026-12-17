import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

function splitPropertyIds(value: unknown): unknown {
  return typeof value === 'string' ? value.split(',') : value;
}

export class FavoriteStatusQueryDto {
  @Transform(({ value }: { value: unknown }) => splitPropertyIds(value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  propertyIds!: string[];
}
