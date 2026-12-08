import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../users/user.entity';
import { ROLES_KEY } from './roles.decorator';
import { verifyAuthToken } from './token.util';

export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  role: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers?.authorization;

    if (!authHeader || typeof authHeader !== 'string') {
      throw new UnauthorizedException(
        'Authentication required. Sign in to perform operational changes.',
      );
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Invalid authorization header format.');
    }

    const payload = verifyAuthToken(token);
    if (!payload) {
      throw new UnauthorizedException(
        'Session expired or invalid. Please sign in again.',
      );
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true, status: true },
    });

    if (!user || user.status !== 'Active') {
      throw new UnauthorizedException(
        'Operator account is inactive or no longer exists.',
      );
    }

    request.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    } satisfies AuthenticatedUser;

    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException(
        'Your role does not permit this administrative operation.',
      );
    }

    return true;
  }
}
