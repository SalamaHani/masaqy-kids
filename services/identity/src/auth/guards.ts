import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_ERRORS, type AccessTokenClaims, type Permission, type Role } from '@masaqy/contracts';
import { IS_PUBLIC_KEY, problem } from '@masaqy/nest-common';
import type { AuthedRequest } from '../common/request-context';
import { TokenService } from './token.service';

export { Public } from '@masaqy/nest-common';

// The same metadata keys as @masaqy/nest-common: its decorators, imported here by mistake,
// must still be enforced by this guard (a mismatch would let every caller through).
const REQUIRED_PERMISSIONS = 'masaqy:permissions';
const REQUIRED_ROLE = 'masaqy:role';
const TOKEN_SCOPE = 'masaqy:scope';

/** Route needs ALL of these permissions (staff actions). */
export const RequirePermissions = (...perms: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, perms);

/** Route needs this role (e.g. only parents manage children). */
export const RequireRole = (role: Role) => SetMetadata(REQUIRED_ROLE, role);

/**
 * Which token scope a route accepts. Default for every route: "user" (adults).
 * Child tokens are refused everywhere except routes marked @ChildOnly().
 */
export const ChildOnly = () => SetMetadata(TOKEN_SCOPE, 'child');

/** The verified access-token claims of the caller. */
export const Auth = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AccessTokenClaims =>
    ctx.switchToHttp().getRequest<AuthedRequest>().auth!,
);

/**
 * Global guard, deny by default:
 * 1. a valid access token unless the route is @Public()
 * 2. the right token scope (adult routes never accept child tokens, and the reverse)
 * 3. @RequireRole() and @RequirePermissions()
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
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
      req.auth = await this.tokens.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException(problem(AUTH_ERRORS.INVALID_TOKEN, 'Your session expired.'));
    }

    const wantedScope = this.reflector.getAllAndOverride<'child'>(TOKEN_SCOPE, targets) ?? 'user';
    if (req.auth.scope !== wantedScope) {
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
