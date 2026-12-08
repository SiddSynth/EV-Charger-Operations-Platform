import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  TICKET_PRIORITIES,
  TicketPriority,
} from '../common/normalization.util';
import { Charger } from '../chargers/charger.entity';
import { MaintenanceTicket } from './maintenance-ticket.entity';

@Injectable()
export class MaintenanceService {
  constructor(
    @InjectRepository(MaintenanceTicket)
    private readonly ticketRepository: Repository<MaintenanceTicket>,

    @InjectRepository(Charger)
    private readonly chargerRepository: Repository<Charger>,
  ) {}

  findAll() {
    return this.ticketRepository.find({
      relations: {
        charger: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async create(chargerId: number, issue: string, priority: string) {
    if (!Number.isInteger(chargerId) || chargerId <= 0) {
      throw new BadRequestException('A valid chargerId is required');
    }

    const trimmedIssue = typeof issue === 'string' ? issue.trim() : '';
    if (trimmedIssue.length < 3 || trimmedIssue.length > 500) {
      throw new BadRequestException(
        'Issue description must be between 3 and 500 characters',
      );
    }

    const trimmedPriority =
      typeof priority === 'string' ? priority.trim() : '';
    if (!TICKET_PRIORITIES.includes(trimmedPriority as TicketPriority)) {
      throw new BadRequestException(
        `Priority must be one of: ${TICKET_PRIORITIES.join(', ')}`,
      );
    }

    const charger = await this.chargerRepository.findOneBy({
      id: chargerId,
    });

    if (!charger) {
      throw new NotFoundException('Charger not found');
    }

    charger.status = 'Maintenance';
    await this.chargerRepository.save(charger);

    const ticket = this.ticketRepository.create({
      charger,
      issue: trimmedIssue,
      priority: trimmedPriority,
      status: 'Open',
    });

    return this.ticketRepository.save(ticket);
  }

  async resolve(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException('A valid positive ticket id is required');
    }

    const ticket = await this.ticketRepository.findOne({
      where: { id },
      relations: { charger: true },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    if ((ticket.status || '').toLowerCase() === 'resolved') {
      throw new BadRequestException('Ticket is already resolved');
    }

    ticket.status = 'Resolved';
    return this.ticketRepository.save(ticket);
  }
}
