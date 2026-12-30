import {
  createParamDecorator,
  ExecutionContext,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { AuthedRequest } from '@masaqy/nest-common';
import { Prisma, PrismaClient } from '../generated/prisma';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

export interface RequestContext {
  ip: string | null;
  requestId: string | null;
}

export const Ctx = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  return { ip: req.ip ?? null, requestId: typeof req.id === 'string' ? req.id : null };
});

export interface AuditEntry {
  action: string;
  actorId: string | null;
  targetType?: string;
  targetId?: string;
  /** never personal data from forms, never file contents */
  metadata?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, ctx?: RequestContext): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: { ...entry, ip: ctx?.ip ?? null, requestId: ctx?.requestId ?? null },
      });
    } catch (err) {
      this.logger.error({ err, action: entry.action }, 'audit write failed');
    }
  }
}

/** Cursor pagination helper: fetch one extra row to know whether there is a next page. */
export function page<T extends { id: string }>(rows: T[], take: number) {
  const hasMore = rows.length > take;
  const items = hasMore ? rows.slice(0, take) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}
