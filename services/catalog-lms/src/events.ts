import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventBus, OutboxRelay, type OutboxRow, type OutboxStore } from '@masaqy/nest-common';
import { PrismaService } from './common';

/** Rows that failed this often stay in the table for a person to look at (lastError). */
const MAX_ATTEMPTS = 25;

/** The relay's view of this service's OutboxEvent table. */
export function prismaOutboxStore(prisma: PrismaService): OutboxStore {
  return {
    pending: (limit) =>
      prisma.outboxEvent.findMany({
        where: { publishedAt: null, attempts: { lt: MAX_ATTEMPTS } },
        orderBy: { createdAt: 'asc' },
        take: limit,
        select: { id: true, type: true, payload: true, createdAt: true },
      }) as Promise<OutboxRow[]>,
    markPublished: async (ids) => {
      await prisma.outboxEvent.updateMany({
        where: { id: { in: ids } },
        data: { publishedAt: new Date() },
      });
    },
    markFailed: async (id, error) => {
      await prisma.outboxEvent.update({
        where: { id },
        data: { attempts: { increment: 1 }, lastError: error.slice(0, 300) },
      });
    },
  };
}

/**
 * Publishes this service's domain events (ADR 0017). Without RABBITMQ_URL (tests, a laptop
 * without the broker) nothing is published and events simply wait in the outbox table.
 */
@Injectable()
export class EventsRelay implements OnModuleInit, OnModuleDestroy {
  private bus: EventBus | null = null;
  private relay: OutboxRelay | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly url: string | undefined,
  ) {}

  onModuleInit(): void {
    if (!this.url) return;
    this.bus = new EventBus({ url: this.url });
    this.bus.start();
    this.relay = new OutboxRelay(prismaOutboxStore(this.prisma), this.bus, {
      source: 'catalog-lms',
    });
    this.relay.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.relay?.stop();
    await this.bus?.close();
  }

  /** for the readiness check: false while the broker is configured but unreachable */
  get healthy(): boolean {
    return !this.url || Boolean(this.bus?.ready);
  }
}
