import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';

export interface RateDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** seconds until the window resets */
  resetSeconds: number;
}

// INCR the counter; set the expiry only when the key is new. Atomic in one round trip.
const SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
`;

/**
 * Fixed-window counter in Redis, shared by every gateway instance.
 * If Redis is unreachable the request is allowed (fail open) and an error is logged:
 * the identity service still locks accounts after repeated wrong passwords.
 */
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);

  constructor(
    private readonly redis: Redis,
    private readonly prefix = 'rl',
  ) {}

  async hit(
    rule: string,
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateDecision> {
    const windowId = Math.floor(Date.now() / 1000 / windowSeconds);
    const redisKey = `${this.prefix}:${rule}:${key}:${windowId}`;
    try {
      const [count, ttl] = (await this.redis.eval(SCRIPT, 1, redisKey, windowSeconds)) as [
        number,
        number,
      ];
      return {
        allowed: count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        resetSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch (err) {
      this.logger.error({ err, rule }, 'rate limiter unavailable, allowing request');
      return { allowed: true, limit, remaining: limit, resetSeconds: windowSeconds };
    }
  }
}
