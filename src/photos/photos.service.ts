import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { Photo } from './entities/photo.entity';
import {
  UploadPhotosDto,
  GenerateSelectionTokenDto,
  SelectPhotosDto,
} from './dto';
import { FileService } from '../common/services/file.service';
import { EventsService } from '../events/events.service';
import { UsersService } from '../users/users.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { OrdersService } from '../orders/orders.service';

interface PhotoSelectionPayload {
  eventId: string;
  clientId: string;
  exp: number;
}

@Injectable()
export class PhotosService {
  constructor(
    @InjectRepository(Photo)
    private photoRepository: Repository<Photo>,
    private fileService: FileService,
    private eventsService: EventsService,
    private usersService: UsersService,
    private whatsappService: WhatsappService,
    private ordersService: OrdersService,
    private jwtService: JwtService,
  ) {}

  async uploadPhotos(
    files: Express.Multer.File[],
    uploadDto: UploadPhotosDto,
  ): Promise<Photo[]> {
    const event = await this.eventsService.findOne(uploadDto.eventId);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const photos: Photo[] = [];

    for (const file of files) {
      const processedFile = await this.fileService.processPhotoUpload(file);

      const photo = this.photoRepository.create({
        ...processedFile,
        eventId: uploadDto.eventId,
        clientId: uploadDto.clientId,
      });

      photos.push(await this.photoRepository.save(photo));
    }

    return photos;
  }

  async findByEvent(eventId: string): Promise<Photo[]> {
    return this.photoRepository.find({
      where: { eventId },
      relations: ['event', 'client'],
    });
  }

  async findByClient(clientId: string, eventId: string): Promise<Photo[]> {
    return this.photoRepository.find({
      where: { eventId, clientId },
      relations: ['event'],
    });
  }

  async generateSelectionToken(
    dto: GenerateSelectionTokenDto,
  ): Promise<string> {
    const event = await this.eventsService.findOne(dto.eventId);
    const client = await this.usersService.findById(dto.clientId);

    const payload: PhotoSelectionPayload = {
      eventId: dto.eventId,
      clientId: dto.clientId,
      exp: Math.floor(Date.now() / 1000) + 30 * 60, // 30 minutes
    };

    const token = this.jwtService.sign(payload);

    // Send WhatsApp message with selection link
    await this.whatsappService.sendPhotoSelectionLink(
      client.whatsappNumber,
      event.name,
      token,
    );

    return token;
  }

  validateSelectionToken(token: string): PhotoSelectionPayload {
    try {
      const payload = this.jwtService.verify<PhotoSelectionPayload>(token);

      if (payload.exp < Math.floor(Date.now() / 1000)) {
        throw new UnauthorizedException('Token has expired');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async getPhotosForSelection(token: string): Promise<Photo[]> {
    const payload = this.validateSelectionToken(token);

    return this.photoRepository.find({
      where: { eventId: payload.eventId },
      select: ['id', 'filename', 'watermarkPath', 'createdAt'],
    });
  }

  async selectPhotos(token: string, selectDto: SelectPhotosDto): Promise<void> {
    const payload = this.validateSelectionToken(token);

    // Verify photos belong to the event
    const photos = await this.photoRepository.find({
      where: {
        eventId: payload.eventId,
        id: In(selectDto.photoIds),
      },
    });

    if (photos.length !== selectDto.photoIds.length) {
      throw new BadRequestException('Some photos do not belong to this event');
    }

    // Create order with selected photos
    await this.ordersService.createFromPhotoSelection(
      payload.clientId,
      payload.eventId,
      selectDto.photoIds,
    );
  }

  async getPhotoFile(
    id: string,
    type: 'thumbnail' | 'watermark',
  ): Promise<string> {
    const photo = await this.photoRepository.findOne({ where: { id } });

    if (!photo) {
      throw new NotFoundException('Photo not found');
    }

    const filePath =
      type === 'thumbnail' ? photo.thumbnailPath : photo.watermarkPath;
    return this.fileService.getFilePath(filePath);
  }

  async deletePhoto(id: string): Promise<void> {
    const photo = await this.photoRepository.findOne({ where: { id } });

    if (!photo) {
      throw new NotFoundException('Photo not found');
    }

    // Delete files
    this.fileService.deleteFile(photo.originalPath);
    this.fileService.deleteFile(photo.thumbnailPath);
    this.fileService.deleteFile(photo.watermarkPath);

    // Delete from database
    await this.photoRepository.remove(photo);
  }
}
