import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { AuthGuard, RolesGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard';
import { MaintenanceService } from './maintenance.services';

@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get()
  findAll() {
    return this.maintenanceService.findAll();
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('Admin', 'Employee')
  @RateLimit({ limit: 30, windowMs: 60 * 1000, keyPrefix: 'maintenance-create' })
  create(
    @Body()
    body: {
      chargerId: number | string;
      issue: string;
      priority: string;
    },
  ) {
    return this.maintenanceService.create(
      Number(body?.chargerId),
      body?.issue,
      body?.priority,
    );
  }

  @Put(':id/resolve')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('Admin', 'Employee')
  @RateLimit({ limit: 30, windowMs: 60 * 1000, keyPrefix: 'maintenance-resolve' })
  resolve(@Param('id', ParseIntPipe) id: number) {
    if (id <= 0) {
      throw new BadRequestException('Ticket id must be a positive integer');
    }
    return this.maintenanceService.resolve(id);
  }
}
