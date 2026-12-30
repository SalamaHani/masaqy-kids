import './load-test-env';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { PrismaClient } from '../generated/prisma';

/** Once per run: migrate the test database and empty the orders (the audit log is append-only). */
export default async function globalSetup(): Promise<void> {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: process.env,
    stdio: 'pipe',
  });
  const prisma = new PrismaClient();
  try {
    await prisma.webhookEvent.deleteMany();
    await prisma.order.deleteMany();
  } finally {
    await prisma.$disconnect();
  }
}
