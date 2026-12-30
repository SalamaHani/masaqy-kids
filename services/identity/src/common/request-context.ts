import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AccessTokenClaims } from '@masaqy/contracts';
import type { Request } from 'express';

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export type AuthedRequest = Request & { id?: string; auth?: AccessTokenClaims };

export function contextOf(req: AuthedRequest): RequestContext {
  const ua = req.headers['user-agent'];
  return {
    ip: req.ip ?? null,
    userAgent: typeof ua === 'string' ? ua.slice(0, 300) : null,
    requestId: typeof req.id === 'string' ? req.id : null,
  };
}

/** Injects ip, user agent and request id (for sessions and the audit log). */
export const Ctx = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext =>
  contextOf(ctx.switchToHttp().getRequest<AuthedRequest>()),
);
