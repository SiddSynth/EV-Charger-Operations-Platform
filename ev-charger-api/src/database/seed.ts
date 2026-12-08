import { DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse/sync';
import * as dotenv from 'dotenv';

// Load environmental variables
dotenv.config();

import { hashPassword } from '../auth/password.util';
import { Charger } from '../chargers/charger.entity';
import { MaintenanceTicket } from '../maintenance/maintenance-ticket.entity';
import { User } from '../users/user.entity';

function createSeedDataSource() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    return new DataSource({
      type: 'postgres',
      url: databaseUrl,
      entities: [Charger, User, MaintenanceTicket],
      synchronize: true,
    });
  }

  const host = process.env.PGHOST || 'localhost';
  const port = Number(process.env.PGPORT || 5432);
  const username = process.env.PGUSER || 'postgres';
  const password = process.env.PGPASSWORD;
  const database = process.env.PGDATABASE || 'ev_charger_db';

  if (!password) {
    throw new Error(
      'Database credentials missing. Set DATABASE_URL or PGPASSWORD in ev-charger-api/.env before running seed.',
    );
  }

  return new DataSource({
    type: 'postgres',
    host,
    port,
    username,
    password,
    database,
    entities: [Charger, User, MaintenanceTicket],
    synchronize: true,
  });
}

async function seed() {
  const dataSource = createSeedDataSource();
  await dataSource.initialize();

  console.log('Database connected.');

  // Seed Users with salted scrypt password hashes
  const userRepository = dataSource.getRepository(User);
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'admin123';
  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD || 'employee123';
  const inactivePassword = process.env.SEED_INACTIVE_PASSWORD || 'inactive123';

  const mockUsers = [
    {
      name: 'Vishal',
      email: 'vishal@evcompany.com',
      password: hashPassword(adminPassword),
      role: 'Admin',
      status: 'Active',
    },
    {
      name: 'Satyam',
      email: 'satyam@evcompany.com',
      password: hashPassword(employeePassword),
      role: 'Employee',
      status: 'Active',
    },
    {
      name: 'Rahul',
      email: 'rahul@evcompany.com',
      password: hashPassword(inactivePassword),
      role: 'Employee',
      status: 'Inactive',
    },
  ];

  for (const mu of mockUsers) {
    let user = await userRepository.findOneBy({ email: mu.email });
    if (!user) {
      user = userRepository.create(mu);
    } else {
      user.name = mu.name;
      user.status = mu.status;
      user.role = mu.role;
      user.password = mu.password;
    }
    await userRepository.save(user);
    console.log(`User ${mu.email} created/updated.`);
  }

  const filePath = path.join(
    process.cwd(),
    'data',
    'Indian_EV_Stations_Simplified.csv',
  );

  const csvFile = fs.readFileSync(filePath, 'utf-8');

  const records = parse(csvFile, {
    columns: true,
    skip_empty_lines: true,
  });

  const chargerRepository = dataSource.getRepository(Charger);

  const existingChargersCount = await chargerRepository.count();
  if (existingChargersCount > 0) {
    console.log('Database already has chargers. Skipping charger seeding.');
    await dataSource.destroy();
    return;
  }

  const chargers = records.map((record: any) => {
    const charger = new Charger();

    charger.stationName = String(record['Station Name'] || '').trim();
    charger.city = String(record['City'] || '').trim();
    charger.state = String(record['State'] || '').trim();
    charger.latitude = Number(record['Latitude']);
    charger.longitude = Number(record['Longitude']);
    charger.operator = String(record['Operator'] || '').trim();
    charger.usageType = String(record['Usage Type'] || '').trim();
    charger.connectorType = String(record['Connector Type'] || '').trim();
    charger.powerKw = Number(record['Power (kW)']);
    charger.status = 'Online';

    return charger;
  });

  await chargerRepository.save(chargers);

  console.log(`${chargers.length} chargers inserted.`);

  await dataSource.destroy();
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
