import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class RejectPropertyDto {
  @Transform(({ value }) => trimString(value as unknown))
  @IsString()
  @Length(5, 500)
  reason!: string;
}
