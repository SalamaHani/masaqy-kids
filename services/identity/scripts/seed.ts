/**
 * Idempotent seed: roles, permissions and their links from @masaqy/contracts,
 * plus the first administrator if none exists yet (from SEED_ADMIN_* env vars).
 * Run: pnpm db:seed
 */
import 'dotenv/config';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Role } from '@masaqy/contracts';
import { PrismaClient } from '../generated/prisma';
import { Algorithm, hash } from '@node-rs/argon2';
import { checkPasswordPolicy } from '../src/auth/password.service';

const ROLE_NAMES: Record<Role, string> = {
  ADMIN: 'Administrator',
  TRAINER: 'Trainer',
  PARENT: 'Parent',
  CHILD: 'Child',
};

export async function seedRbac(prisma: PrismaClient): Promise<void> {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
  }
  for (const key of ROLES) {
    const role = await prisma.role.upsert({
      where: { key },
      update: { name: ROLE_NAMES[key] },
      create: { key, name: ROLE_NAMES[key] },
    });
    const wanted = await prisma.permission.findMany({
      where: { key: { in: [...ROLE_PERMISSIONS[key]] } },
    });
    // the catalog is the source of truth: replace the role's permissions with exactly this list
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: wanted.map((p) => ({ roleId: role.id, permissionId: p.id })),
      }),
    ]);
  }
}

async function seedFirstAdmin(prisma: PrismaClient): Promise<string> {
  const admins = await prisma.user.count({
    where: { roles: { some: { role: { key: 'ADMIN' } } } },
  });
  if (admins > 0) return 'an administrator already exists, skipped';

  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim() || 'Administrator';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) return 'no SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD set, skipped';

  const problems = checkPasswordPolicy(password, { email, name });
  if (problems.length)
    throw new Error(`SEED_ADMIN_PASSWORD is too weak: needs ${problems.join(', ')}`);

  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: await hash(password, {
        algorithm: Algorithm.Argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      }),
      emailVerifiedAt: new Date(),
      roles: { create: { role: { connect: { key: 'ADMIN' } } } },
    },
  });
  return `first administrator created: ${email}`;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedRbac(prisma);
    console.warn(
      `roles and permissions synced (${ROLES.length} roles, ${Object.keys(PERMISSIONS).length} permissions)`,
    );
    console.warn(await seedFirstAdmin(prisma));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
