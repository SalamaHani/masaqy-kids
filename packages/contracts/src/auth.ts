import type { Permission, Role } from './rbac';

export const JWT_ISSUER = 'masaqy-identity';
export const JWT_AUDIENCE = 'masaqy-platform';
export const JWT_ALG = 'EdDSA';

/** Claims inside every access token issued by the identity service. */
export interface AccessTokenClaims {
  /** user id (uuid) */
  sub: string;
  roles: Role[];
  perms: Permission[];
  /** session id, lets a service reject tokens of a revoked session if it needs to */
  sid: string;
  /** "user" for adults (parents, staff); "child" for a child session */
  scope: 'user' | 'child';
  /** child sessions only: the owning parent id */
  pid?: string;
}

/** Machine-readable error codes returned in problem+json bodies (`code`). */
export const AUTH_ERRORS = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_REUSED: 'TOKEN_REUSED',
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  WRONG_SCOPE: 'WRONG_SCOPE',
  PIN_NOT_SET: 'PIN_NOT_SET',
} as const;
export type AuthErrorCode = keyof typeof AUTH_ERRORS;
