import { Controller, DynamicModule, Get, Inject, Module, Res } from '@nestjs/common';
import { Public } from '../public';
import type { Response } from 'express';

/** A readiness probe: resolve = up, reject or time out = down. */
export type HealthCheck = () => Promise<unknown>;

export interface HealthOptions {
  checks: Record<string, HealthCheck>;
  /** per-check timeout in ms (default 2000) */
  timeoutMs?: number;
}

const HEALTH_OPTIONS = Symbol('HEALTH_OPTIONS');

function withTimeout(check: HealthCheck, ms: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    check().then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

@Public()
@Controller('health')
class HealthController {
  constructor(@Inject(HEALTH_OPTIONS) private readonly options: HealthOptions) {}

  /** Liveness: the process is running. Never touches dependencies. */
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /** Readiness: every dependency answered. 503 if any one did not. */
  @Get('ready')
  async ready(@Res() res: Response) {
    const timeout = this.options.timeoutMs ?? 2000;
    const entries = Object.entries(this.options.checks);
    const results = await Promise.allSettled(entries.map(([, c]) => withTimeout(c, timeout)));

    const checks: Record<string, 'up' | 'down'> = {};
    results.forEach((r, i) => {
      checks[entries[i]![0]] = r.status === 'fulfilled' ? 'up' : 'down';
    });
    const ok = Object.values(checks).every((s) => s === 'up');

    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'error', checks });
  }
}

@Module({})
export class HealthModule {
  static register(options: HealthOptions): DynamicModule {
    return {
      module: HealthModule,
      controllers: [HealthController],
      providers: [{ provide: HEALTH_OPTIONS, useValue: options }],
    };
  }
}
