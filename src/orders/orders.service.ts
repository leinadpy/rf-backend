import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThanOrEqual } from 'typeorm';
import { Order } from './entities/order.entity';
import { Photo } from '../photos/entities/photo.entity';
import { CreateOrderDto, UpdateOrderDto, PaymentDto } from './dto';
import { OrderStatus } from '../common/enums';
import { UsersService } from '../users/users.service';
import { EventsService } from '../events/events.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(Photo)
    private photoRepository: Repository<Photo>,
    private usersService: UsersService,
    private eventsService: EventsService,
    private whatsappService: WhatsappService,
  ) {}

  async create(createOrderDto: CreateOrderDto): Promise<Order> {
    // Verify client and event exist
    await this.usersService.findById(createOrderDto.clientId);
    await this.eventsService.findOne(createOrderDto.eventId);

    // Verify photos exist and belong to the event
    const photos = await this.photoRepository.find({
      where: {
        id: In(createOrderDto.photoIds),
        eventId: createOrderDto.eventId,
      },
    });

    if (photos.length !== createOrderDto.photoIds.length) {
      throw new BadRequestException(
        'Some photos do not exist or do not belong to this event',
      );
    }

    const orderNumber = await this.generateOrderNumber();

    const order = this.orderRepository.create({
      ...createOrderDto,
      orderNumber,
      remainingAmount: createOrderDto.totalAmount,
    });

    const savedOrder = await this.orderRepository.save(order);

    // Associate photos with order
    await this.photoRepository.update(
      { id: In(createOrderDto.photoIds) },
      { isSelected: true },
    );

    return this.findOne(savedOrder.id);
  }

  async createFromPhotoSelection(
    clientId: string,
    eventId: string,
    photoIds: string[],
  ): Promise<Order> {
    // Calculate total amount (base price + extra photos if applicable)
    const photosCount = photoIds.length;
    const basePhotoPrice = 5; // $5 per photo
    const totalAmount = photosCount * basePhotoPrice;

    const createOrderDto: CreateOrderDto = {
      clientId,
      eventId,
      photoIds,
      totalAmount,
      notes: `Order created from photo selection. ${photosCount} photos selected.`,
    };

    return this.create(createOrderDto);
  }

  async findAll(): Promise<Order[]> {
    return this.orderRepository.find({
      relations: ['client', 'event', 'selectedPhotos'],
      order: { createdAt: 'DESC' },
    });
  }

  async findByClient(clientId: string): Promise<Order[]> {
    return this.orderRepository.find({
      where: { clientId },
      relations: ['event', 'selectedPhotos'],
      order: { createdAt: 'DESC' },
    });
  }

  async findByEvent(eventId: string): Promise<Order[]> {
    return this.orderRepository.find({
      where: { eventId },
      relations: ['client', 'selectedPhotos'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: ['client', 'event', 'selectedPhotos'],
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    return order;
  }

  async update(id: string, updateOrderDto: UpdateOrderDto): Promise<Order> {
    const order = await this.findOne(id);

    // Recalculate remaining amount if paid amount changes
    if (updateOrderDto.paidAmount !== undefined) {
      const newPaidAmount = updateOrderDto.paidAmount;
      const remainingAmount = order.totalAmount - newPaidAmount;
      updateOrderDto.remainingAmount = remainingAmount;

      // If fully paid, update status and set download expiration
      if (
        remainingAmount <= 0 &&
        order.status === OrderStatus.PAYMENT_PENDING
      ) {
        updateOrderDto.status = OrderStatus.PAID;
        updateOrderDto.downloadExpiresAt = new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000,
        ).toISOString(); // 30 days

        // Send WhatsApp notification
        await this.whatsappService.sendPhotosReadyNotification(
          order.client.whatsappNumber,
          order.event.name,
        );
      }
    }

    Object.assign(order, updateOrderDto);
    return this.orderRepository.save(order);
  }

  async processPayment(id: string, paymentDto: PaymentDto): Promise<Order> {
    const order = await this.findOne(id);

    const newPaidAmount = order.paidAmount + paymentDto.amount;
    const remainingAmount = order.totalAmount - newPaidAmount;

    // Update order
    const updatedOrder = await this.update(id, {
      paidAmount: newPaidAmount,
      remainingAmount,
      status:
        remainingAmount <= 0 ? OrderStatus.PAID : OrderStatus.PAYMENT_PENDING,
    });

    // Send payment confirmation
    await this.whatsappService.sendPaymentConfirmation(
      order.client.whatsappNumber,
      order.event.name,
      paymentDto.amount,
    );

    return updatedOrder;
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order> {
    const order = await this.findOne(id);

    // Send WhatsApp notification for specific status changes
    if (status === OrderStatus.READY_FOR_PICKUP) {
      await this.whatsappService.sendPhysicalPhotosReadyNotification(
        order.client.whatsappNumber,
        order.event.name,
      );
    }

    return this.update(id, { status });
  }

  async remove(id: string): Promise<void> {
    const order = await this.findOne(id);
    await this.orderRepository.remove(order);
  }

  private async generateOrderNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');

    // Get count of orders today
    const startOfDay = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
    );

    const ordersToday = await this.orderRepository.count({
      where: {
        createdAt: MoreThanOrEqual(startOfDay),
      },
    });

    const sequence = (ordersToday + 1).toString().padStart(3, '0');

    return `RF${year}${month}${day}${sequence}`;
  }
}
