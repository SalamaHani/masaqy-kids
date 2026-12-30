import { randomBytes } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Algorithm, hash, verify } from '@node-rs/argon2';

// OWASP 2024 baseline for argon2id: m=19 MiB, t=2, p=1.
const ARGON = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

const COMMON = new Set([
  'password123',
  'password1234',
  '1234567890',
  '0123456789',
  'qwertyuiop',
  'qwerty12345',
  'masaqy12345',
  'masaqykids1',
  'iloveyou123',
  'abcdefghij',
]);

/** Returns the list of rules the password breaks (empty = acceptable). */
export function checkPasswordPolicy(
  password: string,
  context: { email?: string; name?: string } = {},
): string[] {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN) problems.push(`at least ${PASSWORD_MIN} characters`);
  if (password.length > PASSWORD_MAX) problems.push(`at most ${PASSWORD_MAX} characters`);
  if (!/\p{L}/u.test(password)) problems.push('at least one letter');
  if (!/\p{N}/u.test(password)) problems.push('at least one number');

  const lower = password.toLowerCase();
  if (COMMON.has(lower)) problems.push('not a common password');
  const local = context.email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local))
    problems.push('must not contain your email');
  return problems;
}

@Injectable()
export class PasswordService implements OnModuleInit {
  /** real hash of a random value: checking against it costs the same as a real login */
  private dummyHash = '';

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash(randomBytes(16).toString('hex'));
  }

  hash(password: string): Promise<string> {
    return hash(password, ARGON);
  }

  async verify(passwordHash: string | null, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash ?? this.dummyHash, password);
    } catch {
      return false;
    }
  }

  /** Spend the same time as a real check, so response time does not reveal unknown emails. */
  async burnTime(password: string): Promise<void> {
    await this.verify(this.dummyHash, password);
  }
}
