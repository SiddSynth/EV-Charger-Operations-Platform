import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, RolesGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard';
import { ChargersService } from './chargers.service';

@Controller('chargers')
export class ChargersController {
  constructor(private readonly chargersService: ChargersService) {}

  @Get()
  findAll() {
    return this.chargersService.findAll();
  }

  @Get('stats')
  getStats() {
    return this.chargersService.getStats();
  }

  @Get('analytics')
  getAnalytics() {
    return this.chargersService.getAnalytics();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    if (id <= 0) {
      throw new BadRequestException('Charger id must be a positive integer');
    }
    return this.chargersService.findOne(id);
  }

  @Put(':id/status')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('Admin', 'Employee')
  @RateLimit({ limit: 60, windowMs: 60 * 1000, keyPrefix: 'charger-status' })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body('status') status: string,
  ) {
    if (id <= 0) {
      throw new BadRequestException('Charger id must be a positive integer');
    }
    return this.chargersService.updateStatus(id, status);
  }
}
