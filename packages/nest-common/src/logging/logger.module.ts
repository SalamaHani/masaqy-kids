import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DynamicModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { pinoHttp, type Options as HttpLoggerOptions } from 'pino-http';

export const REQUEST_ID_HEADER = 'x-request-id';

// Accept an incoming request id only if it looks safe (prevents log injection).
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

/** Fields that must never reach the logs (credentials, child PINs, tokens). */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.pin',
  '*.token',
  '*.refreshToken',
  '*.accessToken',
  '*.secret',
];

export interface LoggingOptions {
  service: string;
  level?: string;
  /** human-readable output for local development */
  pretty?: boolean;
}

export function resolveRequestId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id =
    typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

/** The pino-http settings shared by every service. */
export function httpLoggerOptions(options: LoggingOptions): HttpLoggerOptions {
  return {
    level: options.level ?? 'info',
    base: { service: options.service },
    // keep an id already given by an earlier middleware in this process
    genReqId: (req, res) => (req as { id?: string }).id ?? resolveRequestId(req, res),
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/health') },
    transport: options.pretty
      ? { target: 'pino-pretty', options: { singleLine: true } }
      : undefined,
  };
}

/**
 * Plain Express middleware version, for code that runs before Nest's router
 * (the gateway's proxy). Gives the request an id and an access log line.
 */
export function createHttpLogger(options: LoggingOptions) {
  return pinoHttp(httpLoggerOptions(options));
}

/** Structured JSON logging (pino) with request ids and secret redaction. */
export function createLoggerModule(options: LoggingOptions): DynamicModule {
  return LoggerModule.forRoot({ pinoHttp: httpLoggerOptions(options) });
}
