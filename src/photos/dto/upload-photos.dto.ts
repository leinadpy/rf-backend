import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class UploadPhotosDto {
  @IsString()
  @IsNotEmpty()
  eventId: string;

  @IsString()
  @IsOptional()
  clientId?: string; // For associating photos with specific client in public events
}
