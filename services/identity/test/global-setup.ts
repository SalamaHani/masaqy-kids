import './load-test-env';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { PrismaClient } from '../generated/prisma';
import { seedRbac } from '../scripts/seed';

/** Once per test run: migrate the test database and sync roles/permissions. */
export default async function globalSetup(): Promise<void> {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: process.env,
    stdio: 'pipe',
  });
  const prisma = new PrismaClient();
  try {
    await seedRbac(prisma);
    // start from a clean slate (AuditLog is append-only by design and is left alone)
    await prisma.oneTimeToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.childProfile.deleteMany();
    await prisma.userRole.deleteMany();
    await prisma.user.deleteMany();
  } finally {
    await prisma.$disconnect();
  }
}
