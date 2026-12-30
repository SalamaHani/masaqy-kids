import type { Role } from '@masaqy/contracts';
import type { Prisma } from '../../generated/prisma';

export const userWithRoles = {
  roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
} satisfies Prisma.UserInclude;

export type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userWithRoles }>;

export function rolesOf(user: UserWithRoles): Role[] {
  return user.roles.map((r) => r.role.key as Role);
}

export function permissionsOf(user: UserWithRoles): string[] {
  const set = new Set<string>();
  for (const r of user.roles) for (const p of r.role.permissions) set.add(p.permission.key);
  return [...set].sort();
}

/** The only shape of a user that leaves the service. No hashes, no lock counters. */
export function toUserView(user: UserWithRoles) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    locale: user.locale,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    roles: rolesOf(user),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export type UserView = ReturnType<typeof toUserView>;
