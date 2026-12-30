import './load-test-env';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { PrismaClient } from '../generated/prisma';

/** Once per run: migrate the test database and empty it (the seeder fills the library again). */
export default async function globalSetup(): Promise<void> {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: process.env,
    stdio: 'pipe',
  });
  const prisma = new PrismaClient();
  try {
    await prisma.coloringBook.deleteMany();
    await prisma.facePhoto.deleteMany();
    await prisma.artwork.deleteMany();
    await prisma.activityResult.deleteMany();
    await prisma.story.deleteMany();
    await prisma.activitySession.deleteMany();
    await prisma.coloringTemplate.deleteMany();
    await prisma.coloringCategory.deleteMany();
  } finally {
    await prisma.$disconnect();
  }
}
