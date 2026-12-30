import { Logger } from '@nestjs/common';
import { AUTH_ERRORS } from '@masaqy/contracts';
import type { ProblemDetails } from '@masaqy/nest-common';
import type { NextFunction, Request, Response } from 'express';
import type { GatewayConfig } from './config';
import { forwardRequestHeaders, proxy, type ProxyFailure } from './proxy';
import type { RateLimiter } from './rate-limiter';
import { API_PREFIX, GLOBAL_RATE, matchRateRule, matchRoute, type ServiceName } from './routes';
import type { TokenVerifier } from './token-verifier';

type GatewayRequest = Request & { id?: string };

// Dot segments, encoded dots/slashes, backslashes and double slashes could reach
// routes the gateway does not expose. Reject them outright.
const SUSPICIOUS_PATH = /(\.\.|%2e|%2f|%5c|\\|\/\/)/i;

export interface GatewayDeps {
  config: GatewayConfig;
  limiter: RateLimiter;
  verifier: TokenVerifier;
  upstreams: Record<ServiceName, string>;
}

function send(res: Response, req: GatewayRequest, p: Omit<ProblemDetails, 'type'>) {
  res
    .status(p.status)
    .type('application/problem+json')
    .json({ type: 'about:blank', ...p, requestId: req.id });
}

function setRateHeaders(res: Response, limit: number, remaining: number, reset: number) {
  res.setHeader('RateLimit-Limit', String(limit));
  res.setHeader('RateLimit-Remaining', String(remaining));
  res.setHeader('RateLimit-Reset', String(reset));
}

export function createGatewayHandler(deps: GatewayDeps) {
  const logger = new Logger('Gateway');
  const { config, limiter, verifier } = deps;

  return async function gateway(req: GatewayRequest, res: Response, next: NextFunction) {
    if (!req.url.startsWith(`${API_PREFIX}/`)) return next();
    const path = req.url.slice(API_PREFIX.length); // keeps the query string

    if (SUSPICIOUS_PATH.test(path.split('?')[0]!)) {
      return send(res, req, { status: 400, title: 'Bad Request', detail: 'Invalid path.' });
    }

    const route = matchRoute(path);
    if (!route)
      return send(res, req, { status: 404, title: 'Not Found', detail: 'No such endpoint.' });

    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > (route.maxBodyBytes ?? config.MAX_BODY_BYTES)) {
      return send(res, req, {
        status: 413,
        title: 'Payload Too Large',
        detail: 'The request body is too large.',
      });
    }
    if (req.headers['transfer-encoding'] && !req.headers['content-length']) {
      return send(res, req, {
        status: 411,
        title: 'Length Required',
        detail: 'Send a Content-Length header.',
      });
    }

    const ip = req.ip ?? 'unknown';
    if (config.RATE_LIMIT_ENABLED) {
      const global = await limiter.hit(
        GLOBAL_RATE.name,
        ip,
        GLOBAL_RATE.limit,
        GLOBAL_RATE.windowSeconds,
      );
      const rule = matchRateRule(req.method, path);
      const strict = rule
        ? await limiter.hit(rule.name, ip, rule.limit, rule.windowSeconds)
        : undefined;
      const shown = strict ?? global;
      setRateHeaders(res, shown.limit, shown.remaining, shown.resetSeconds);

      const blocked = [global, strict].find((d) => d && !d.allowed);
      if (blocked) {
        res.setHeader('Retry-After', String(blocked.resetSeconds));
        logger.warn({ ip, path: path.split('?')[0], rule: rule?.name ?? 'global' }, 'rate limited');
        return send(res, req, {
          status: 429,
          title: 'Too Many Requests',
          detail: 'Too many attempts. Wait a little and try again.',
          code: 'RATE_LIMITED',
        });
      }
    }

    if (route.auth === 'required') {
      const header = req.headers.authorization;
      const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
      if (!token) {
        return send(res, req, {
          status: 401,
          title: 'Unauthorized',
          detail: 'Sign in first.',
          code: AUTH_ERRORS.INVALID_TOKEN,
        });
      }
      let claims;
      try {
        claims = await verifier.verify(token);
      } catch {
        return send(res, req, {
          status: 401,
          title: 'Unauthorized',
          detail: 'Your session expired.',
          code: AUTH_ERRORS.INVALID_TOKEN,
        });
      }
      if (claims.scope !== (route.scope ?? 'user')) {
        return send(res, req, {
          status: 403,
          title: 'Forbidden',
          detail: 'This area is not available here.',
          code: AUTH_ERRORS.WRONG_SCOPE,
        });
      }
    }

    const headers = forwardRequestHeaders(req.headers, ip, req.id ?? '', req.protocol);
    try {
      await proxy(
        req,
        res,
        { baseUrl: deps.upstreams[route.service], path, timeoutMs: config.UPSTREAM_TIMEOUT_MS },
        headers,
      );
    } catch (reason) {
      const failure = reason as ProxyFailure;
      logger.error(
        { service: route.service, failure, path: path.split('?')[0] },
        'upstream call failed',
      );
      if (res.headersSent) return res.destroy();
      return failure === 'timeout'
        ? send(res, req, {
            status: 504,
            title: 'Gateway Timeout',
            detail: 'The service took too long to answer.',
          })
        : send(res, req, {
            status: 502,
            title: 'Bad Gateway',
            detail: 'The service is not available right now.',
          });
    }
  };
}
