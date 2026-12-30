import './load-test-env';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { PrismaClient } from '../generated/prisma';
import { seedCatalog, seedContent } from '../scripts/seed';

/** Once per run: migrate the test database, reset content to the seed, empty the forms. */
export default async function globalSetup(): Promise<void> {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: process.env,
    stdio: 'pipe',
  });
  const prisma = new PrismaClient();
  try {
    await prisma.ticketMessage.deleteMany();
    await prisma.supportTicket.deleteMany();
    await prisma.submissionFile.deleteMany();
    await prisma.submission.deleteMany();
    await prisma.assignment.deleteMany();
    await prisma.quizAttempt.deleteMany();
    await prisma.quiz.deleteMany(); // questions cascade
    await prisma.certificate.deleteMany();
    await prisma.projectImage.deleteMany();
    await prisma.project.deleteMany();
    await prisma.attendance.deleteMany();
    await prisma.lessonProgress.deleteMany();
    await prisma.enrollment.deleteMany();
    await prisma.lesson.deleteMany();
    await prisma.courseModule.deleteMany();
    await prisma.lessonFile.deleteMany();
    await prisma.cohort.deleteMany(); // sessions cascade
    await prisma.course.deleteMany();
    await prisma.program.deleteMany();
    await prisma.section.deleteMany();
    await prisma.page.deleteMany();
    await prisma.faqItem.deleteMany();
    await prisma.siteSetting.deleteMany();
    await prisma.mediaAsset.deleteMany();
    await prisma.partnershipRequest.deleteMany();
    await prisma.contactMessage.deleteMany();
    await prisma.outboxEvent.deleteMany();
    await seedContent(prisma);
    await seedCatalog(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
