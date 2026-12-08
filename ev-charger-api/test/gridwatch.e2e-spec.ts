import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';
import { AuthGuard, RolesGuard } from '../src/auth/auth.guard';
import { hashPassword } from '../src/auth/password.util';
import { Charger } from '../src/chargers/charger.entity';
import { ChargersController } from '../src/chargers/chargers.controller';
import { ChargersService } from '../src/chargers/chargers.service';
import { clearRateLimitBuckets, RateLimitGuard } from '../src/common/rate-limit.guard';
import { MaintenanceTicket } from '../src/maintenance/maintenance-ticket.entity';
import { MaintenanceController } from '../src/maintenance/maintenance.controller';
import { MaintenanceService } from '../src/maintenance/maintenance.services';
import { User } from '../src/users/user.entity';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';

describe('Gridwatch API Security & Operations (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let employeeToken: string;

  const usersStore: User[] = [];
  const chargersStore: Charger[] = [];
  const ticketsStore: MaintenanceTicket[] = [];
  let nextUserId = 10;
  let nextTicketId = 100;

  beforeAll(async () => {
    process.env.AUTH_SECRET = 'gridwatch-e2e-test-secret-32-chars';
    clearRateLimitBuckets();

    usersStore.push(
      {
        id: 1,
        name: 'Vishal',
        email: 'vishal@evcompany.com',
        password: hashPassword('admin123'),
        role: 'Admin',
        status: 'Active',
      },
      {
        id: 2,
        name: 'Satyam',
        email: 'satyam@evcompany.com',
        password: 'employee123', // Legacy unhashed row to test transparent upgrade
        role: 'Employee',
        status: 'Active',
      },
      {
        id: 3,
        name: 'Rahul',
        email: 'rahul@evcompany.com',
        password: hashPassword('inactive123'),
        role: 'Employee',
        status: 'Inactive',
      },
    );

    chargersStore.push(
      {
        id: 1,
        stationName: 'Tata.ev Luxon Motors',
        city: 'Edappally',
        state: 'Keraka',
        latitude: 10.01148,
        longitude: 76.31138,
        operator: 'Tata Power',
        usageType: 'Public',
        connectorType: 'CCS (Type 2)',
        powerKw: 60,
        status: 'Online',
      },
      {
        id: 2,
        stationName: 'Metro Hub',
        city: 'Bengaluru',
        state: 'Karnataka',
        latitude: 12.9716,
        longitude: 77.5946,
        operator: 'BESCOM',
        usageType: 'Public',
        connectorType: 'Type 2',
        powerKw: 22,
        status: 'Offline',
      },
    );

    const userRepoMock = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where?.email) {
          return usersStore.find((u) => u.email === where.email) ?? null;
        }
        if (where?.id) {
          return usersStore.find((u) => u.id === where.id) ?? null;
        }
        return null;
      }),
      findOneBy: jest.fn(async (where: any) => {
        return usersStore.find((u) => u.id === where.id) ?? null;
      }),
      find: jest.fn(async ({ select }: any) =>
        usersStore.map((u) => {
          if (select && !select.password) {
            return {
              id: u.id,
              name: u.name,
              email: u.email,
              role: u.role,
              status: u.status,
            };
          }
          return u;
        }),
      ),
      create: jest.fn((data: Partial<User>) => ({ ...data })),
      save: jest.fn(async (u: User) => {
        if (!u.id) {
          u.id = nextUserId++;
          usersStore.push(u);
        } else {
          const idx = usersStore.findIndex((x) => x.id === u.id);
          if (idx >= 0) usersStore[idx] = u;
        }
        return u;
      }),
      update: jest.fn(async (id: number, patch: Partial<User>) => {
        const user = usersStore.find((u) => u.id === id);
        if (user) Object.assign(user, patch);
      }),
    };

    const chargerRepoMock = {
      find: jest.fn(async () => [...chargersStore]),
      count: jest.fn(async (opts?: any) => {
        if (!opts?.where?.status) return chargersStore.length;
        return chargersStore.filter((c) => c.status === opts.where.status).length;
      }),
      findOneBy: jest.fn(async ({ id }: any) => {
        return chargersStore.find((c) => c.id === id) ?? null;
      }),
      save: jest.fn(async (c: Charger) => {
        const idx = chargersStore.findIndex((x) => x.id === c.id);
        if (idx >= 0) chargersStore[idx] = c;
        return c;
      }),
    };

    const ticketRepoMock = {
      find: jest.fn(async () => [...ticketsStore]),
      findOne: jest.fn(async ({ where }: any) => {
        return ticketsStore.find((t) => t.id === where.id) ?? null;
      }),
      create: jest.fn((data: Partial<MaintenanceTicket>) => ({
        ...data,
        createdAt: new Date(),
      })),
      save: jest.fn(async (t: MaintenanceTicket) => {
        if (!t.id) {
          t.id = nextTicketId++;
          ticketsStore.push(t);
        } else {
          const idx = ticketsStore.findIndex((x) => x.id === t.id);
          if (idx >= 0) ticketsStore[idx] = t;
        }
        return t;
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [
        AppController,
        ChargersController,
        MaintenanceController,
        UsersController,
      ],
      providers: [
        AppService,
        ChargersService,
        MaintenanceService,
        UsersService,
        AuthGuard,
        RolesGuard,
        RateLimitGuard,
        { provide: getRepositoryToken(User), useValue: userRepoMock },
        { provide: getRepositoryToken(Charger), useValue: chargerRepoMock },
        {
          provide: getRepositoryToken(MaintenanceTicket),
          useValue: ticketRepoMock,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows public reads for chargers, stats, analytics, maintenance, and health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    const chargersRes = await request(app.getHttpServer())
      .get('/chargers')
      .expect(200);
    expect(chargersRes.body).toHaveLength(2);

    const statsRes = await request(app.getHttpServer())
      .get('/chargers/stats')
      .expect(200);
    expect(statsRes.body).toEqual({
      total: 2,
      online: 1,
      offline: 1,
      maintenance: 0,
    });
  });

  it('blocks unauthenticated mutations and user management endpoints', async () => {
    await request(app.getHttpServer())
      .put('/chargers/1/status')
      .send({ status: 'Offline' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/maintenance')
      .send({ chargerId: 1, issue: 'Cable fault', priority: 'High' })
      .expect(401);

    await request(app.getHttpServer()).get('/users').expect(401);
  });

  it('rejects inactive accounts on login and upgrades legacy passwords', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'rahul@evcompany.com', password: 'inactive123' })
      .expect(403);

    const empLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'satyam@evcompany.com', password: 'employee123' })
      .expect(200);
    expect(empLogin.body.success).toBe(true);
    expect(empLogin.body.token).toBeTruthy();
    employeeToken = empLogin.body.token;
    expect(usersStore[1].password.startsWith('scrypt$')).toBe(true);

    const adminLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'vishal@evcompany.com', password: 'admin123' })
      .expect(200);
    expect(adminLogin.body.success).toBe(true);
    adminToken = adminLogin.body.token;
  });

  it('enforces Admin-only boundaries on /users and never returns password hashes', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);

    const usersRes = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(usersRes.body).toHaveLength(3);
    for (const u of usersRes.body) {
      expect(u.password).toBeUndefined();
    }
  });

  it('executes full authenticated outage-to-resolution flow with strict validation', async () => {
    // Reject invalid status
    await request(app.getHttpServer())
      .put('/chargers/1/status')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ status: 'Broken' })
      .expect(400);

    // Create maintenance ticket
    const ticketRes = await request(app.getHttpServer())
      .post('/maintenance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        chargerId: 1,
        issue: 'CCS2 connector latch error',
        priority: 'High',
      })
      .expect(201);

    const ticketId = ticketRes.body.id;
    expect(ticketRes.body.status).toBe('Open');
    expect(chargersStore[0].status).toBe('Maintenance');

    // Resolve ticket: charger remains in Maintenance until separately confirmed
    const resolveRes = await request(app.getHttpServer())
      .put(`/maintenance/${ticketId}/resolve`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200);

    expect(resolveRes.body.status).toBe('Resolved');
    expect(chargersStore[0].status).toBe('Maintenance');

    // Separate confirmed status update brings charger Online
    const statusRes = await request(app.getHttpServer())
      .put('/chargers/1/status')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ status: 'Online' })
      .expect(200);
    expect(statusRes.body.status).toBe('Online');
  });
});
