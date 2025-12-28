import { IsNotEmpty, IsNumber, Min } from 'class-validator';

export class PaymentDto {
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  amount: number;
}
