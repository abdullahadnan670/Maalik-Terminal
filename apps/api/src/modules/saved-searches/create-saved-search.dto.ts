import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { SearchPropertiesQueryDto } from '../properties/search-properties-query.dto';

function trimName(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateSavedSearchDto {
  @Transform(({ value }: { value: unknown }) => trimName(value))
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => SearchPropertiesQueryDto)
  filters!: SearchPropertiesQueryDto;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;
}
