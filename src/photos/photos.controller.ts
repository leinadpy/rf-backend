import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  UploadedFiles,
  UseInterceptors,
  Query,
  Res,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { PhotosService } from './photos.service';
import {
  UploadPhotosDto,
  GenerateSelectionTokenDto,
  SelectPhotosDto,
} from './dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../common/enums';
import { User } from '../users/entities/user.entity';
import * as fs from 'fs';

@Controller('photos')
export class PhotosController {
  constructor(private readonly photosService: PhotosService) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  @UseInterceptors(FilesInterceptor('photos', 50)) // Max 50 photos at once
  async uploadPhotos(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() uploadDto: UploadPhotosDto,
  ) {
    return this.photosService.uploadPhotos(files, uploadDto);
  }

  @Get('event/:eventId')
  @UseGuards(JwtAuthGuard)
  async findByEvent(
    @Param('eventId') eventId: string,
    @CurrentUser() user: User,
  ) {
    // Clients can only see their own photos or public event photos
    if (user.role === UserRole.CLIENT) {
      return this.photosService.findByClient(user.id, eventId);
    }
    return this.photosService.findByEvent(eventId);
  }

  @Post('generate-selection-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  generateSelectionToken(@Body() dto: GenerateSelectionTokenDto) {
    return this.photosService.generateSelectionToken(dto);
  }

  @Get('selection')
  getPhotosForSelection(@Query('token') token: string) {
    return this.photosService.getPhotosForSelection(token);
  }

  @Post('select')
  selectPhotos(
    @Query('token') token: string,
    @Body() selectDto: SelectPhotosDto,
  ) {
    return this.photosService.selectPhotos(token, selectDto);
  }

  @Get(':id/:type')
  async getPhotoFile(
    @Param('id') id: string,
    @Param('type') type: 'thumbnail' | 'watermark',
    @Res() res: Response,
  ) {
    const filePath = await this.photosService.getPhotoFile(id, type);

    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Photo not found');
    }

    // Set headers to prevent right-click save for watermarked images
    if (type === 'watermark') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    res.sendFile(filePath);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  deletePhoto(@Param('id') id: string) {
    return this.photosService.deletePhoto(id);
  }
}
