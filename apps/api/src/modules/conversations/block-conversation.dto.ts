import { IsBoolean } from 'class-validator';

export class BlockConversationDto {
  @IsBoolean()
  blocked!: boolean;
}
