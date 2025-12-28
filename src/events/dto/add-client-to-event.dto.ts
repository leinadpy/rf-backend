import {
  IsNotEmpty,
  IsString,
  IsNumber,
  Min,
  IsOptional,
} from 'class-validator';

export class AddClientToEventDto {
  @IsString()
  @IsNotEmpty()
  whatsappNumber: string;

  @IsNumber()
  @Min(0)
  depositPaid: number;

  @IsString()
  @IsOptional()
  clientName?: string;
}
