import { IsArray, IsNotEmpty, IsString } from 'class-validator';

export class SelectPhotosDto {
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  photoIds: string[];
}
