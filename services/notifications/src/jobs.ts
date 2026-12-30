import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EVENT_TYPES } from '@masaqy/contracts';
import { EventBus } from '@masaqy/nest-common';
import { NOTIFICATIONS_CONFIG, type NotificationsConfig } from './config';
import { NotificationsService } from './notifications.service';

export const QUEUE = 'notifications.events';

/**
 * The service's background work (ADR 0017):
 * - consumes domain events from RabbitMQ (queue `notifications.events`, dead letters in
 *   `notifications.events.dead`);
 * - sends due emails every few seconds;
 * - queues session reminders every 15 minutes, and tidies old rows once an hour.
 * Tests switch the timers off (BACKGROUND_JOBS=false) and call the service directly.
 */
@Injectable()
export class Jobs implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Jobs.name);
  private bus: EventBus | null = null;
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly busy = new Set<string>();

  constructor(
    private readonly notifications: NotificationsService,
    @Inject(NOTIFICATIONS_CONFIG) private readonly config: NotificationsConfig,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.RABBITMQ_URL) {
      this.bus = new EventBus({ url: this.config.RABBITMQ_URL });
      await this.bus.consume(QUEUE, EVENT_TYPES, async (event) => {
        await this.notifications.handleEvent(event);
      });
      this.bus.start();
    }
    if (!this.config.BACKGROUND_JOBS) return;
    this.every('emails', 5_000, () => this.notifications.sendDueEmails());
    this.every('reminders', 15 * 60_000, () => this.notifications.queueReminders(), 30_000);
    this.every('cleanup', 3600_000, () => this.notifications.cleanUp(), 60_000);
  }

  /** runs fn every ms (first run after `first` ms), never two runs of the same job at once */
  private every(name: string, ms: number, fn: () => Promise<unknown>, first = ms): void {
    const run = async () => {
      if (this.busy.has(name)) return;
      this.busy.add(name);
      try {
        await fn();
      } catch (err) {
        this.logger.error({ err, job: name }, 'background job failed');
      } finally {
        this.busy.delete(name);
      }
    };
    const start = setTimeout(() => {
      void run();
      const t = setInterval(() => void run(), ms);
      t.unref();
      this.timers.push(t);
    }, first);
    start.unref();
    this.timers.push(start);
  }

  /** for the readiness check: false while the broker is configured but unreachable */
  get healthy(): boolean {
    return !this.config.RABBITMQ_URL || Boolean(this.bus?.ready);
  }

  async onModuleDestroy(): Promise<void> {
    for (const t of this.timers) clearTimeout(t);
    await this.bus?.close();
  }
}
