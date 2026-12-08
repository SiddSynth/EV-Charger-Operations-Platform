import { BadRequestException, NotFoundException } from '@nestjs/common';

import { MaintenanceService } from './maintenance.services';

describe('MaintenanceService', () => {
  const createService = () => {
    const ticketRepository = {
      create: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
    };
    const chargerRepository = {
      findOneBy: jest.fn(),
      save: jest.fn(),
    };

    return {
      service: new MaintenanceService(
        ticketRepository as any,
        chargerRepository as any,
      ),
      ticketRepository,
      chargerRepository,
    };
  };

  it('returns a not found response when resolving a missing ticket', async () => {
    const { service, ticketRepository } = createService();
    ticketRepository.findOne.mockResolvedValue(null);

    await expect(service.resolve(1)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects incomplete or invalid maintenance tickets with bad request', async () => {
    const { service } = createService();

    await expect(
      service.create(Number.NaN, 'Connector fault', 'High'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create(1, '', 'High')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.create(1, 'Connector fault', 'Urgent'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('resolves an open ticket without automatically altering charger status', async () => {
    const { service, ticketRepository, chargerRepository } = createService();
    const charger = { id: 4, status: 'Maintenance' };
    const ticket = { id: 9, status: 'Open', charger };
    ticketRepository.findOne.mockResolvedValue(ticket);
    ticketRepository.save.mockImplementation(async (t) => t);

    const resolved = await service.resolve(9);
    expect(resolved.status).toBe('Resolved');
    expect(charger.status).toBe('Maintenance');
    expect(chargerRepository.save).not.toHaveBeenCalled();
  });

  it('rejects resolving a ticket that is already resolved', async () => {
    const { service, ticketRepository } = createService();
    ticketRepository.findOne.mockResolvedValue({ id: 9, status: 'Resolved' });

    await expect(service.resolve(9)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
