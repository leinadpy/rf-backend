import { IsNotEmpty, IsString } from 'class-validator';

export class GenerateSelectionTokenDto {
  @IsString()
  @IsNotEmpty()
  eventId: string;

  @IsString()
  @IsNotEmpty()
  clientId: string;
}
