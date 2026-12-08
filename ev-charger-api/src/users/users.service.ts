import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';

import { hashPassword } from '../auth/password.util';
import { USER_ROLES, UserRole } from '../common/normalization.util';
import { User } from './user.entity';

export type PublicUser = Omit<User, 'password'>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    };
  }

  findByEmail(email: string) {
    return this.userRepository.findOne({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async upgradePasswordHash(userId: number, plainPassword: string) {
    await this.userRepository.update(userId, {
      password: hashPassword(plainPassword),
    });
  }

  async create(
    name: string,
    email: string,
    password: string | undefined,
    role: string,
  ) {
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      throw new BadRequestException('Name must be between 2 and 80 characters');
    }

    const normalizedEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new BadRequestException('A valid email address is required');
    }

    const normalizedRole = typeof role === 'string' ? role.trim() : '';
    if (!USER_ROLES.includes(normalizedRole as UserRole)) {
      throw new BadRequestException(
        `Role must be one of: ${USER_ROLES.join(', ')}`,
      );
    }

    const existing = await this.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    let plainPassword = typeof password === 'string' ? password.trim() : '';
    let generatedPassword: string | undefined;

    if (!plainPassword) {
      plainPassword = randomBytes(9).toString('base64url');
      generatedPassword = plainPassword;
    } else if (plainPassword.length < 8) {
      throw new BadRequestException(
        'Password must be at least 8 characters long',
      );
    }

    const user = this.userRepository.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hashPassword(plainPassword),
      role: normalizedRole,
      status: 'Active',
    });

    const saved = await this.userRepository.save(user);
    return {
      ...this.toPublicUser(saved),
      ...(generatedPassword ? { temporaryPassword: generatedPassword } : {}),
    };
  }

  async findAll(): Promise<PublicUser[]> {
    return this.userRepository.find({
      select: { id: true, name: true, email: true, role: true, status: true },
      order: {
        id: 'ASC',
      },
    });
  }

  async toggleStatus(id: number, actorUserId?: number): Promise<PublicUser> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException('A valid positive user id is required');
    }

    if (actorUserId && actorUserId === id) {
      throw new BadRequestException(
        'You cannot deactivate your own active administrator account',
      );
    }

    const user = await this.userRepository.findOneBy({ id });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.status = user.status === 'Active' ? 'Inactive' : 'Active';
    const saved = await this.userRepository.save(user);
    return this.toPublicUser(saved);
  }
}
