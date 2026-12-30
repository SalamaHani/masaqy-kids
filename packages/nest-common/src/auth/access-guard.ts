import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type Provider,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import {
  AUTH_ERRORS,
  JWT_ALG,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type AccessTokenClaims,
  type Permission,
  type Role,
} from '@masaqy/contracts';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Request } from 'express';
import { problem } from '../errors/problem.filter';
import { IS_PUBLIC_KEY } from '../public';

const REQUIRED_PERMISSIONS = 'masaqy:permissions';
const REQUIRED_ROLE = 'masaqy:role';
const TOKEN_SCOPE = 'masaqy:scope';

/** Route needs ALL of these permissions (staff actions). */
export const RequirePermissions = (...perms: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, perms);
/** Route needs this role. */
export const RequireRole = (role: Role) => SetMetadata(REQUIRED_ROLE, role);
/** Route accepts child tokens only. Every other route refuses them. */
export const ChildOnly = () => SetMetadata(TOKEN_SCOPE, 'child');

export type AuthedRequest = Request & { id?: string; auth?: AccessTokenClaims };

/** The verified access-token claims of the caller. */
export const Auth = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AccessTokenClaims =>
    ctx.switchToHttp().getRequest<AuthedRequest>().auth!,
);

export const TOKEN_KEYS = Symbol('TOKEN_KEYS');

/** Verifies access tokens issued by the identity service (Ed25519, public keys only). */
export async function verifyAccessToken(
  token: string,
  keys: JWTVerifyGetKey,
): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, keys, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    algorithms: [JWT_ALG],
    typ: 'at+jwt',
  });
  return payload as unknown as AccessTokenClaims;
}

/**
 * Global guard for every service except identity, deny by default:
 * valid token unless @Public(), right scope (child tokens only on @ChildOnly()),
 * then @RequireRole() and @RequirePermissions().
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_KEYS) private readonly keys: JWTVerifyGetKey,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token)
      throw new UnauthorizedException(problem(AUTH_ERRORS.INVALID_TOKEN, 'Sign in first.'));
    try {
      req.auth = await verifyAccessToken(token, this.keys);
    } catch {
      throw new UnauthorizedException(problem(AUTH_ERRORS.INVALID_TOKEN, 'Your session expired.'));
    }

    const scope = this.reflector.getAllAndOverride<'child'>(TOKEN_SCOPE, targets) ?? 'user';
    if (req.auth.scope !== scope) {
      throw new ForbiddenException(
        problem(AUTH_ERRORS.WRONG_SCOPE, 'This area is not available here.'),
      );
    }
    const role = this.reflector.getAllAndOverride<Role>(REQUIRED_ROLE, targets);
    if (role && !req.auth.roles.includes(role)) {
      throw new ForbiddenException('You do not have permission to do this.');
    }
    const required = this.reflector.getAllAndOverride<Permission[]>(REQUIRED_PERMISSIONS, targets);
    if (required?.length) {
      const granted = new Set(req.auth.perms);
      if (!required.every((p) => granted.has(p))) {
        throw new ForbiddenException('You do not have permission to do this.');
      }
    }
    return true;
  }
}

/**
 * Providers that turn on the guard for a whole service.
 * `keys` defaults to the identity service's JWKS; tests pass a local key set.
 */
export function accessGuardProviders(options: {
  identityUrl?: string;
  keys?: JWTVerifyGetKey;
}): Provider[] {
  const keys =
    options.keys ??
    createRemoteJWKSet(new URL('/.well-known/jwks.json', options.identityUrl), {
      cacheMaxAge: 10 * 60_000,
      cooldownDuration: 30_000,
    });
  return [
    { provide: TOKEN_KEYS, useValue: keys },
    { provide: APP_GUARD, useClass: AccessGuard },
  ];
}
