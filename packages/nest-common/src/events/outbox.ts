import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { EventEnvelope, EventPayloads, EventType } from '@masaqy/contracts';

/** A row of a service's own `OutboxEvent` table. */
export interface OutboxRow {
  id: string;
  type: string;
  payload: unknown;
  createdAt: Date;
}

/**
 * The data for a new outbox row, typed by event. Write it with the same Prisma transaction
 * client as the change it describes, so the event exists if and only if the change does:
 *
 *   await tx.outboxEvent.create({ data: outboxEvent('billing.order.paid', { ... }) });
 */
export function outboxEvent<T extends EventType>(
  type: T,
  payload: EventPayloads[T],
): { id: string; type: T; payload: JsonObject } {
  // checked against the event's payload type above, then handed to Prisma as plain JSON
  return { id: randomUUID(), type, payload: payload as unknown as JsonObject };
}

/** Structurally the same as Prisma's JSON input, without importing a service's client. */
export type JsonValue = string | number | boolean | null | JsonObject | readonly JsonValue[];
export interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}

/** How the relay reads and updates a service's outbox table. */
export interface OutboxStore {
  /** oldest unpublished rows that still have attempts left */
  pending(limit: number): Promise<OutboxRow[]>;
  markPublished(ids: string[]): Promise<void>;
  markFailed(id: string, error: string): Promise<void>;
}

export interface Publisher {
  readonly ready: boolean;
  publish(event: EventEnvelope): Promise<void>;
}

export interface OutboxRelayOptions {
  /** the service name stored in each envelope */
  source: string;
  intervalMs?: number;
  batchSize?: number;
}

/**
 * Moves events from a service's outbox table to RabbitMQ (transactional outbox, ADR 0017).
 * Rows are published oldest first and marked only after the broker confirms, so an event is
 * never lost; a crash between the two steps sends it again, which consumers absorb by id.
 * Run one relay per service (a second instance would publish duplicates, which is still safe).
 */
export class OutboxRelay {
  private readonly logger = new Logger('OutboxRelay');
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly store: OutboxStore,
    private readonly bus: Publisher,
    private readonly options: OutboxRelayOptions,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.options.intervalMs ?? 1000);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One pass; returns how many events went out. Public for tests. */
  async tick(): Promise<number> {
    if (this.running || !this.bus.ready) return 0;
    this.running = true;
    let sent = 0;
    try {
      const rows = await this.store.pending(this.options.batchSize ?? 50);
      const done: string[] = [];
      for (const row of rows) {
        try {
          await this.bus.publish({
            id: row.id,
            type: row.type as EventType,
            occurredAt: row.createdAt.toISOString(),
            source: this.options.source,
            payload: row.payload as EventEnvelope['payload'],
          });
          done.push(row.id);
        } catch (err) {
          await this.store.markFailed(row.id, err instanceof Error ? err.message : String(err));
          // keep order: stop at the first failure and try again on the next pass
          break;
        }
      }
      if (done.length) await this.store.markPublished(done);
      sent = done.length;
    } catch (err) {
      this.logger.error({ err }, 'outbox relay pass failed');
    } finally {
      this.running = false;
    }
    return sent;
  }
}
