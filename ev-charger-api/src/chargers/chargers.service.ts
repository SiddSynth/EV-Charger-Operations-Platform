import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  CHARGER_STATUSES,
  ChargerStatus,
  normalizeConnectorType,
  normalizeOperatorName,
  normalizeStateName,
} from '../common/normalization.util';
import { MaintenanceTicket } from '../maintenance/maintenance-ticket.entity';
import { Charger } from './charger.entity';

@Injectable()
export class ChargersService {
  constructor(
    @InjectRepository(Charger)
    private readonly chargerRepository: Repository<Charger>,
    @Optional()
    @InjectRepository(MaintenanceTicket)
    private readonly ticketRepository?: Repository<MaintenanceTicket>,
  ) {}

  findAll() {
    return this.chargerRepository.find({
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException('A valid positive charger id is required');
    }

    const charger = await this.chargerRepository.findOneBy({ id });

    if (!charger) {
      throw new NotFoundException('Charger not found');
    }

    return charger;
  }

  async getStats() {
    const total = await this.chargerRepository.count();

    const online = await this.chargerRepository.count({
      where: { status: 'Online' },
    });

    const offline = await this.chargerRepository.count({
      where: { status: 'Offline' },
    });

    const maintenance = await this.chargerRepository.count({
      where: { status: 'Maintenance' },
    });

    return {
      total,
      online,
      offline,
      maintenance,
    };
  }

  async getAnalytics() {
    const chargers = await this.chargerRepository.find();
    const tickets = this.ticketRepository
      ? await this.ticketRepository.find({
          relations: { charger: true },
        })
      : [];

    const byState: Record<string, number> = {};
    const byOperator: Record<string, number> = {};
    const byConnector: Record<string, number> = {};
    const byStatus: Record<ChargerStatus, number> = {
      Online: 0,
      Offline: 0,
      Maintenance: 0,
    };
    const powerByState: Record<string, number> = {};
    const powerDistribution = {
      under22Kw: 0,
      from22To49Kw: 0,
      from50To149Kw: 0,
      kw150Plus: 0,
    };

    let totalPower = 0;
    let fastChargers = 0;
    let slowChargers = 0;

    chargers.forEach((charger) => {
      const state = normalizeStateName(charger.state);
      byState[state] = (byState[state] || 0) + 1;

      const operator = normalizeOperatorName(charger.operator);
      byOperator[operator] = (byOperator[operator] || 0) + 1;

      const connector = normalizeConnectorType(charger.connectorType);
      byConnector[connector] = (byConnector[connector] || 0) + 1;

      const status = charger.status as ChargerStatus;
      if (status in byStatus) {
        byStatus[status] += 1;
      }

      const power = Number.isFinite(charger.powerKw) ? charger.powerKw : 0;
      totalPower += power;
      powerByState[state] = Math.round(((powerByState[state] || 0) + power) * 10) / 10;

      if (power >= 150) {
        powerDistribution.kw150Plus += 1;
      } else if (power >= 50) {
        powerDistribution.from50To149Kw += 1;
      } else if (power >= 22) {
        powerDistribution.from22To49Kw += 1;
      } else {
        powerDistribution.under22Kw += 1;
      }

      if (power >= 50) {
        fastChargers++;
      } else {
        slowChargers++;
      }
    });

    const openTicketsByState: Record<string, number> = {};
    const openTicketsByCity: Record<string, number> = {};
    let totalOpenTickets = 0;
    let highPriorityOpenTickets = 0;

    tickets.forEach((ticket) => {
      if ((ticket.status || '').toLowerCase() !== 'open') {
        return;
      }
      totalOpenTickets += 1;
      if ((ticket.priority || '').toLowerCase() === 'high') {
        highPriorityOpenTickets += 1;
      }
      if (ticket.charger) {
        const state = normalizeStateName(ticket.charger.state);
        const city = (ticket.charger.city || 'Unknown').trim() || 'Unknown';
        const locationKey = `${city}, ${state}`;
        openTicketsByState[state] = (openTicketsByState[state] || 0) + 1;
        openTicketsByCity[locationKey] =
          (openTicketsByCity[locationKey] || 0) + 1;
      }
    });

    return {
      totalChargers: chargers.length,
      totalPower: Math.round(totalPower * 10) / 10,
      fastChargers,
      slowChargers,
      byState,
      byOperator,
      byConnector,
      byStatus,
      powerByState,
      powerDistribution,
      totalOpenTickets,
      highPriorityOpenTickets,
      openTicketsByState,
      openTicketsByCity,
    };
  }

  async updateStatus(id: number, status: string) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException('A valid positive charger id is required');
    }

    const normalizedStatus = typeof status === 'string' ? status.trim() : '';
    if (!CHARGER_STATUSES.includes(normalizedStatus as ChargerStatus)) {
      throw new BadRequestException(
        `Status must be one of: ${CHARGER_STATUSES.join(', ')}`,
      );
    }

    const charger = await this.chargerRepository.findOneBy({ id });
    if (!charger) {
      throw new NotFoundException('Charger not found');
    }

    charger.status = normalizedStatus;
    return this.chargerRepository.save(charger);
  }
}
