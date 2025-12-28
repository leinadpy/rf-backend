import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto, AddClientToEventDto } from './dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole, EventStatus } from '../common/enums';
import { User } from '../users/entities/user.entity';

@Controller('events')
@UseGuards(JwtAuthGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  create(@Body() createEventDto: CreateEventDto) {
    return this.eventsService.create(createEventDto);
  }

  @Get()
  findAll(@CurrentUser() user: User) {
    // Clients only see public events, admins see all
    if (user.role === UserRole.CLIENT) {
      return this.eventsService.findPublic();
    }
    return this.eventsService.findAll();
  }

  @Get('my-events')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT)
  findMyEvents(@CurrentUser() user: User) {
    return this.eventsService.findByClient(user.id);
  }

  @Get('public')
  findPublicEvents() {
    return this.eventsService.findPublic();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  update(@Param('id') id: string, @Body() updateEventDto: UpdateEventDto) {
    return this.eventsService.update(id, updateEventDto);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.eventsService.remove(id);
  }

  @Post(':id/add-client')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  addClientToEvent(
    @Param('id') id: string,
    @Body() addClientDto: AddClientToEventDto,
  ) {
    return this.eventsService.addClientToPublicEvent(id, addClientDto);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_USER)
  updateStatus(@Param('id') id: string, @Body('status') status: EventStatus) {
    return this.eventsService.updateStatus(id, status);
  }
}
