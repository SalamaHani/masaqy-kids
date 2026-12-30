import {
  request as httpRequest,
  type IncomingHttpHeaders,
  type OutgoingHttpHeaders,
} from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '@masaqy/nest-common';

// hop-by-hop headers (RFC 9110 §7.6.1) never travel through a proxy
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

// request headers the services must not receive from the outside world
const STRIPPED_REQUEST = new Set([
  ...HOP_BY_HOP,
  'host',
  'cookie', // the web app sends tokens as Bearer; cookies stay between the browser and Next.js
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'forwarded',
]);

// response headers the services must not set on the public response
const STRIPPED_RESPONSE = new Set([...HOP_BY_HOP, 'set-cookie', 'x-powered-by']);

export function forwardRequestHeaders(
  incoming: IncomingHttpHeaders,
  clientIp: string,
  requestId: string,
  proto: string,
): OutgoingHttpHeaders {
  const out: OutgoingHttpHeaders = {};
  // headers named in "Connection" are hop-by-hop too
  const connectionListed = new Set(
    String(incoming.connection ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
  for (const [name, value] of Object.entries(incoming)) {
    const lower = name.toLowerCase();
    if (value === undefined || STRIPPED_REQUEST.has(lower) || connectionListed.has(lower)) continue;
    out[lower] = value;
  }
  // the client IP as the gateway resolved it (from a trusted proxy only); never a client-supplied chain
  out['x-forwarded-for'] = clientIp;
  out['x-forwarded-proto'] = proto;
  out[REQUEST_ID_HEADER] = requestId;
  return out;
}

export interface ProxyTarget {
  baseUrl: string;
  /** path + query on the upstream, e.g. /auth/login?x=1 */
  path: string;
  timeoutMs: number;
}

export type ProxyFailure = 'timeout' | 'unreachable';

/**
 * Streams the request to the upstream service and the answer back.
 * Resolves when the response is finished; rejects with a ProxyFailure before any byte was sent.
 */
export function proxy(
  req: Request,
  res: Response,
  target: ProxyTarget,
  headers: OutgoingHttpHeaders,
) {
  return new Promise<void>((resolve, reject) => {
    const url = new URL(target.path, target.baseUrl);
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    let settled = false;
    const fail = (reason: ProxyFailure) => {
      if (settled) return;
      settled = true;
      reject(reason);
    };

    const upstream = send(
      url,
      { method: req.method, headers, timeout: target.timeoutMs },
      (upstreamRes) => {
        settled = true;
        res.status(upstreamRes.statusCode ?? 502);
        for (const [name, value] of Object.entries(upstreamRes.headers)) {
          if (value !== undefined && !STRIPPED_RESPONSE.has(name.toLowerCase()))
            res.setHeader(name, value);
        }
        upstreamRes.pipe(res);
        upstreamRes.on('end', resolve);
        upstreamRes.on('error', () => res.destroy());
      },
    );

    upstream.on('timeout', () => {
      upstream.destroy();
      fail('timeout');
    });
    upstream.on('error', () => fail('unreachable'));
    // the client went away: stop the upstream call too
    res.on('close', () => {
      if (!res.writableFinished) upstream.destroy();
    });

    req.pipe(upstream);
  });
}
