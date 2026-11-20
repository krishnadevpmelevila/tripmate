import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../src/generated/prisma/client.js';

export function createSeedClient(): PrismaClient {
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is required to seed');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
