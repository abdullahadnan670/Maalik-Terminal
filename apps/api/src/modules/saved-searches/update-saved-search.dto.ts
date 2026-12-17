import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

function trimName(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class UpdateSavedSearchDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => trimName(value))
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;
}
