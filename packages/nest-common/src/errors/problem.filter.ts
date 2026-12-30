import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** RFC 9457 "problem details" body returned by every service. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  /** machine-readable error code, e.g. EMAIL_NOT_VERIFIED */
  code?: string;
  errors?: string[];
  requestId?: string;
}

/**
 * Throw with a stable code the frontend can switch on:
 * throw new ForbiddenException(problem('EMAIL_NOT_VERIFIED', 'Verify your email first'))
 */
export function problem(code: string, message: string): { code: string; message: string } {
  return { code, message };
}

/**
 * One error format for the whole platform.
 * - HttpExceptions keep their status and message.
 * - Validation errors (from ValidationPipe) are returned as an `errors` list.
 * - Anything else becomes a generic 500. The real error is logged, never sent to the client.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = typeof req.id === 'string' ? req.id : undefined;

    const problem = this.toProblem(exception);
    problem.requestId = requestId;

    if (problem.status >= 500) {
      this.logger.error(
        { err: exception, requestId, path: req.url },
        exception instanceof Error ? exception.message : 'Unhandled exception',
      );
    }

    res.status(problem.status).type('application/problem+json').json(problem);
  }

  private toProblem(exception: unknown): ProblemDetails {
    if (!(exception instanceof HttpException)) {
      return {
        type: 'about:blank',
        title: 'Internal Server Error',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
      };
    }

    const status = exception.getStatus();
    const body = exception.getResponse();
    const title = HttpStatus[status]
      ? HttpStatus[status]
          .toLowerCase()
          .replace(/_/g, ' ')
          .replace(/^\w/, (c) => c.toUpperCase())
      : 'Error';
    const problem: ProblemDetails = { type: 'about:blank', title, status };

    if (typeof body === 'string') {
      problem.detail = body;
    } else if (body && typeof body === 'object') {
      const message = (body as { message?: unknown }).message;
      if (Array.isArray(message)) {
        problem.detail = 'Validation failed';
        problem.errors = message.map(String);
      } else if (typeof message === 'string') {
        problem.detail = message;
      }
      const code = (body as { code?: unknown }).code;
      if (typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(code)) problem.code = code;
    }

    // Never echo internal details for server-side HttpExceptions either.
    if (status >= 500) delete problem.detail;
    return problem;
  }
}
