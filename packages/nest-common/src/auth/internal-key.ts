import { timingSafeEqual } from 'node:crypto';
import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

/** Provide the shared secret under this token: { provide: INTERNAL_KEY, useValue: key }. */
export const INTERNAL_KEY = Symbol('INTERNAL_KEY');
export const INTERNAL_KEY_HEADER = 'x-internal-key';

/**
 * Service-to-service calls (/internal/*, never in the gateway's route table) must carry the
 * shared INTERNAL_API_KEY. Compared in constant time. Use with @Public() on the controller.
 */
@Injectable()
export class InternalKeyGuard implements CanActivate {
  constructor(@Inject(INTERNAL_KEY) private readonly key: string) {}

  canActivate(ctx: ExecutionContext): boolean {
    const given = ctx.switchToHttp().getRequest<Request>().header(INTERNAL_KEY_HEADER) ?? '';
    const a = Buffer.from(given);
    const b = Buffer.from(this.key);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    return true;
  }
}
