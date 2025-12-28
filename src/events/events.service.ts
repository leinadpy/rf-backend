import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from './entities/event.entity';
import { CreateEventDto, UpdateEventDto, AddClientToEventDto } from './dto';
import { EventType, EventStatus } from '../common/enums';
import { UsersService } from '../users/users.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private eventRepository: Repository<Event>,
    private usersService: UsersService,
    private whatsappService: WhatsappService,
  ) {}

  async create(createEventDto: CreateEventDto): Promise<Event> {
    const event = this.eventRepository.create(createEventDto);

    // For private events, ensure client exists
    if (createEventDto.type === EventType.PRIVATE && createEventDto.clientId) {
      await this.usersService.findById(createEventDto.clientId);
    }

    return this.eventRepository.save(event);
  }

  async findAll(): Promise<Event[]> {
    return this.eventRepository.find({
      relations: ['client', 'photos', 'orders'],
      order: { eventDate: 'DESC' },
    });
  }

  async findPublic(): Promise<Event[]> {
    return this.eventRepository.find({
      where: { type: EventType.PUBLIC },
      relations: ['photos', 'orders'],
      order: { eventDate: 'DESC' },
    });
  }

  async findByClient(clientId: string): Promise<Event[]> {
    return this.eventRepository.find({
      where: { clientId },
      relations: ['photos', 'orders'],
      order: { eventDate: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Event> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: ['client', 'photos', 'orders'],
    });

    if (!event) {
      throw new NotFoundException(`Event with ID ${id} not found`);
    }

    return event;
  }

  async update(id: string, updateEventDto: UpdateEventDto): Promise<Event> {
    const event = await this.findOne(id);
    Object.assign(event, updateEventDto);
    return this.eventRepository.save(event);
  }

  async remove(id: string): Promise<void> {
    const event = await this.findOne(id);
    await this.eventRepository.remove(event);
  }

  async addClientToPublicEvent(
    eventId: string,
    addClientDto: AddClientToEventDto,
  ): Promise<Event> {
    const event = await this.findOne(eventId);

    if (event.type !== EventType.PUBLIC) {
      throw new BadRequestException('Can only add clients to public events');
    }

    if (event.status !== EventStatus.SCHEDULED) {
      throw new BadRequestException('Cannot add clients to this event');
    }

    // Check if event has space
    const currentClients = event.orders?.length || 0;
    if (event.maxClients && currentClients >= event.maxClients) {
      throw new BadRequestException('Event is at maximum capacity');
    }

    // Find or create user by WhatsApp number
    let user = await this.usersService.findByEmail(
      `temp_${addClientDto.whatsappNumber}@temp.com`,
    );

    if (!user) {
      user = await this.usersService.create({
        email: `temp_${addClientDto.whatsappNumber}@temp.com`,
        firstName: addClientDto.clientName || 'Cliente',
        lastName: '',
        whatsappNumber: addClientDto.whatsappNumber,
      });
    }

    // Update client account with deposit
    await this.usersService.updateClientAccount(user.id, eventId, {
      totalDebt: event.basePrice || 0,
      totalPaid: addClientDto.depositPaid,
      balance: (event.basePrice || 0) - addClientDto.depositPaid,
    });

    // Send WhatsApp confirmation
    const message = this.buildDepositConfirmationMessage(
      event,
      addClientDto.depositPaid,
      (event.basePrice || 0) - addClientDto.depositPaid,
    );

    await this.whatsappService.sendMessage(
      addClientDto.whatsappNumber,
      message,
    );

    return this.findOne(eventId);
  }

  async updateStatus(id: string, status: EventStatus): Promise<Event> {
    const event = await this.findOne(id);
    event.status = status;
    return this.eventRepository.save(event);
  }

  private buildDepositConfirmationMessage(
    event: Event,
    depositPaid: number,
    remainingAmount: number,
  ): string {
    let message = `✅ *Confirmación de Seña*\n\n`;
    message += `📸 Evento: ${event.name}\n`;
    message += `📅 Fecha: ${event.eventDate.toLocaleDateString()}\n`;
    message += `💰 Seña abonada: $${depositPaid}\n`;

    if (remainingAmount > 0) {
      message += `💳 Saldo pendiente: $${remainingAmount}\n`;
    }

    if (event.minPhotos) {
      message += `📷 Mínimo de fotos incluidas: ${event.minPhotos}\n`;
    }

    message += `\n¡Gracias por confiar en nosotros! 📸✨`;

    return message;
  }
}
