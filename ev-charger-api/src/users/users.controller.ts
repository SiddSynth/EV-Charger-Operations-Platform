import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AuthGuard, AuthenticatedUser, RolesGuard } from '../auth/auth.guard';
import { verifyPassword } from '../auth/password.util';
import { Roles } from '../auth/roles.decorator';
import { signAuthToken } from '../auth/token.util';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard';
import { UsersService } from './users.service';

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 20, windowMs: 15 * 60 * 1000, keyPrefix: 'auth-login' })
  async login(
    @Body()
    body: {
      email?: string;
      password?: string;
    },
  ) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const user = await this.usersService.findByEmail(email);

    if (!user) {
      return {
        success: false,
        message: 'Invalid email or password',
      };
    }

    const { valid, needsRehash } = verifyPassword(password, user.password);
    if (!valid) {
      return {
        success: false,
        message: 'Invalid email or password',
      };
    }

    if (user.status !== 'Active') {
      throw new ForbiddenException(
        'This operator account is inactive. Contact an administrator.',
      );
    }

    if (needsRehash) {
      await this.usersService.upgradePasswordHash(user.id, password);
    }

    const token = signAuthToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return {
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    };
  }

  @Get('auth/me')
  @UseGuards(AuthGuard)
  getProfile(@Req() req: { user: AuthenticatedUser }) {
    return { user: req.user };
  }

  @Get('users')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('Admin')
  findAll() {
    return this.usersService.findAll();
  }

  @Post('users')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('Admin')
  @RateLimit({ limit: 20, windowMs: 60 * 1000, keyPrefix: 'users-create' })
  create(
    @Body()
    body: {
      name?: string;
      email?: string;
      role?: string;
      password?: string;
    },
  ) {
    return this.usersService.create(
      body?.name ?? '',
      body?.email ?? '',
      body?.password,
      body?.role ?? '',
    );
  }

  @Put('users/:id/status')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('Admin')
  @RateLimit({ limit: 30, windowMs: 60 * 1000, keyPrefix: 'users-status' })
  toggleStatus(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    if (id <= 0) {
      throw new BadRequestException('User id must be a positive integer');
    }
    return this.usersService.toggleStatus(id, req.user.id);
  }
}
