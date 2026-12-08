import { BadRequestException, NotFoundException } from '@nestjs/common';

import { ChargersService } from './chargers.service';

describe('ChargersService', () => {
  const createService = () => {
    const chargerRepository = {
      count: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
    };
    const ticketRepository = {
      find: jest.fn(),
    };

    return {
      service: new ChargersService(
        chargerRepository as any,
        ticketRepository as any,
      ),
      chargerRepository,
      ticketRepository,
    };
  };

  it('returns a charger by id', async () => {
    const { service, chargerRepository } = createService();
    const charger = { id: 2566, stationName: 'Tata.ev Luxon Motors' };
    chargerRepository.findOneBy.mockResolvedValue(charger);

    await expect(service.findOne(2566)).resolves.toBe(charger);
  });

  it('returns not found when a charger id does not exist', async () => {
    const { service, chargerRepository } = createService();
    chargerRepository.findOneBy.mockResolvedValue(null);

    await expect(service.findOne(2)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects unsupported charger status values', async () => {
    const { service } = createService();

    await expect(service.updateStatus(1, 'Broken')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('updates charger status for valid values', async () => {
    const { service, chargerRepository } = createService();
    const charger = { id: 10, status: 'Online' };
    chargerRepository.findOneBy.mockResolvedValue(charger);
    chargerRepository.save.mockImplementation(async (c) => c);

    const updated = await service.updateStatus(10, 'Offline');
    expect(updated.status).toBe('Offline');
  });

  it('normalizes states, operators, power tiers, and open ticket locations in analytics', async () => {
    const { service, chargerRepository, ticketRepository } = createService();
    chargerRepository.find.mockResolvedValue([
      {
        id: 1,
        state: 'Keraka',
        city: 'Kochi',
        operator: 'Tata Power',
        connectorType: 'CCS (Type 2)',
        powerKw: 60,
        status: 'Online',
      },
      {
        id: 2,
        state: 'uttar pradesh',
        city: 'Noida',
        operator: '(Unknown Operator)',
        connectorType: 'CEE 3 Pin',
        powerKw: 7.4,
        status: 'Maintenance',
      },
    ]);
    ticketRepository.find.mockResolvedValue([
      {
        id: 1,
        status: 'Open',
        priority: 'High',
        charger: { id: 2, state: 'uttar pradesh', city: 'Noida' },
      },
      {
        id: 2,
        status: 'Resolved',
        priority: 'Low',
        charger: { id: 1, state: 'Kerala', city: 'Kochi' },
      },
    ]);

    const analytics = await service.getAnalytics();
    expect(analytics.byState).toEqual({ Kerala: 1, 'Uttar Pradesh': 1 });
    expect(analytics.byOperator).toEqual({
      'Tata Power': 1,
      'Unknown Operator': 1,
    });
    expect(analytics.totalPower).toBe(67.4);
    expect(analytics.fastChargers).toBe(1);
    expect(analytics.slowChargers).toBe(1);
    expect(analytics.totalOpenTickets).toBe(1);
    expect(analytics.highPriorityOpenTickets).toBe(1);
    expect(analytics.openTicketsByState).toEqual({ 'Uttar Pradesh': 1 });
  });
});
