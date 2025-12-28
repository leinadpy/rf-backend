import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { ClientAccount } from './entities/client-account.entity';
import { CreateUserDto, UpdateUserDto } from './dto';
import { UserRole } from '../common/enums';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(ClientAccount)
    private clientAccountRepository: Repository<ClientAccount>,
  ) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    const user = this.userRepository.create(createUserDto);
    return this.userRepository.save(user);
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.find({
      select: [
        'id',
        'email',
        'firstName',
        'lastName',
        'whatsappNumber',
        'role',
        'isActive',
        'createdAt',
      ],
    });
  }

  async findById(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email } });
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    Object.assign(user, updateUserDto);
    return this.userRepository.save(user);
  }

  async updateRole(id: string, role: UserRole): Promise<User> {
    const user = await this.findById(id);
    user.role = role;
    return this.userRepository.save(user);
  }

  async deactivateUser(id: string): Promise<User> {
    const user = await this.findById(id);
    user.isActive = false;
    return this.userRepository.save(user);
  }

  async activateUser(id: string): Promise<User> {
    const user = await this.findById(id);
    user.isActive = true;
    return this.userRepository.save(user);
  }

  // Client Account Management
  async getClientAccount(
    clientId: string,
    eventId: string,
  ): Promise<ClientAccount> {
    let account = await this.clientAccountRepository.findOne({
      where: { clientId, eventId },
      relations: ['client', 'event'],
    });

    if (!account) {
      account = this.clientAccountRepository.create({
        clientId,
        eventId,
        totalDebt: 0,
        totalPaid: 0,
        balance: 0,
      });
      account = await this.clientAccountRepository.save(account);
    }

    return account;
  }

  async updateClientAccount(
    clientId: string,
    eventId: string,
    data: Partial<ClientAccount>,
  ): Promise<ClientAccount> {
    const account = await this.getClientAccount(clientId, eventId);
    Object.assign(account, data);
    return this.clientAccountRepository.save(account);
  }

  async getClientAccounts(clientId: string): Promise<ClientAccount[]> {
    return this.clientAccountRepository.find({
      where: { clientId },
      relations: ['client', 'event'],
    });
  }
}
