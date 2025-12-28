import {
  IsNotEmpty,
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  IsDateString,
  Min,
} from 'class-validator';
import { EventType } from '../../common/enums';

export class CreateEventDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(EventType)
  type: EventType;

  @IsDateString()
  eventDate: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  basePrice?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  depositAmount?: number;

  @IsNumber()
  @IsOptional()
  @Min(1)
  minPhotos?: number;

  @IsNumber()
  @IsOptional()
  @Min(1)
  maxClients?: number;

  @IsString()
  @IsOptional()
  clientId?: string; // For private events
}
