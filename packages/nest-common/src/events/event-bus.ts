import { Logger } from '@nestjs/common';
import { connect, type ConfirmChannel, type ConsumeMessage } from 'amqplib';
import { EVENTS_EXCHANGE, type EventEnvelope } from '@masaqy/contracts';

type Connection = Awaited<ReturnType<typeof connect>>;

export type EventHandler = (event: EventEnvelope) => Promise<void>;

interface Consumer {
  queue: string;
  routingKeys: readonly string[];
  handler: EventHandler;
}

export interface EventBusOptions {
  url: string;
  /** messages a consumer works on at once */
  prefetch?: number;
  /** wait before reconnecting after the broker goes away */
  reconnectMs?: number;
}

/**
 * RabbitMQ access for publishers and consumers (ADR 0017).
 *
 * - One durable topic exchange (`masaqy.events`); the routing key is the event type.
 * - Publishing uses a confirm channel: `publish` resolves only once the broker has the message,
 *   so the outbox row is marked as sent only then.
 * - Each consumer queue is durable and has a dead-letter queue (`<queue>.dead`). A message that
 *   fails once is retried; one that fails again goes to the dead-letter queue for a person to
 *   look at, instead of looping forever.
 * - The connection heals itself: on loss it reconnects and sets the consumers up again. While it
 *   is down, `ready` is false (publishers simply keep events in their outbox meanwhile).
 */
export class EventBus {
  private readonly logger = new Logger('EventBus');
  private conn: Connection | null = null;
  private channel: ConfirmChannel | null = null;
  private readonly consumers: Consumer[] = [];
  private closing = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: EventBusOptions) {}

  get ready(): boolean {
    return this.channel !== null;
  }

  /** Connects in the background; never throws (the service starts even if RabbitMQ is late). */
  start(): void {
    this.closing = false;
    void this.connectOnce();
  }

  private scheduleReconnect(): void {
    if (this.closing || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.connectOnce();
    }, this.options.reconnectMs ?? 3000);
  }

  private async connectOnce(): Promise<void> {
    try {
      const conn = await connect(this.options.url);
      conn.on('error', (err: unknown) => this.logger.warn({ err }, 'rabbitmq connection error'));
      conn.on('close', () => {
        this.conn = null;
        this.channel = null;
        if (!this.closing) {
          this.logger.warn('rabbitmq connection closed, reconnecting');
          this.scheduleReconnect();
        }
      });
      const channel = await conn.createConfirmChannel();
      channel.on('error', (err: unknown) => this.logger.warn({ err }, 'rabbitmq channel error'));
      await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
      await channel.prefetch(this.options.prefetch ?? 10);
      this.conn = conn;
      this.channel = channel;
      for (const c of this.consumers) await this.setUp(c);
      this.logger.log('rabbitmq connected');
    } catch (err) {
      this.logger.warn({ err }, 'rabbitmq unavailable, retrying');
      this.scheduleReconnect();
    }
  }

  /** Publishes one event and waits for the broker's confirmation. Throws when not connected. */
  async publish(event: EventEnvelope): Promise<void> {
    const ch = this.channel;
    if (!ch) throw new Error('event bus not connected');
    await new Promise<void>((resolve, reject) => {
      ch.publish(
        EVENTS_EXCHANGE,
        event.type,
        Buffer.from(JSON.stringify(event)),
        {
          persistent: true,
          contentType: 'application/json',
          messageId: event.id,
          type: event.type,
          timestamp: Math.floor(Date.parse(event.occurredAt) / 1000),
          appId: event.source,
        },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  /** Registers a consumer; it starts now if connected, otherwise as soon as the bus connects. */
  async consume(
    queue: string,
    routingKeys: readonly string[],
    handler: EventHandler,
  ): Promise<void> {
    const consumer = { queue, routingKeys, handler };
    this.consumers.push(consumer);
    if (this.channel) await this.setUp(consumer);
  }

  private async setUp({ queue, routingKeys, handler }: Consumer): Promise<void> {
    const ch = this.channel;
    if (!ch) return;
    const dead = `${queue}.dead`;
    await ch.assertQueue(dead, { durable: true });
    await ch.assertQueue(queue, {
      durable: true,
      deadLetterExchange: '',
      deadLetterRoutingKey: dead,
    });
    for (const key of routingKeys) await ch.bindQueue(queue, EVENTS_EXCHANGE, key);
    await ch.consume(queue, (msg) => void this.onMessage(ch, msg, handler), { noAck: false });
  }

  private async onMessage(
    ch: ConfirmChannel,
    msg: ConsumeMessage | null,
    handler: EventHandler,
  ): Promise<void> {
    if (!msg) return;
    let event: EventEnvelope;
    try {
      event = JSON.parse(msg.content.toString('utf8')) as EventEnvelope;
      if (!event?.id || !event?.type) throw new Error('not an event envelope');
    } catch (err) {
      this.logger.error({ err }, 'unreadable message sent to the dead-letter queue');
      ch.nack(msg, false, false);
      return;
    }
    try {
      await handler(event);
      ch.ack(msg);
    } catch (err) {
      // first failure: try again once; second: park it in the dead-letter queue
      this.logger.error(
        { err, eventId: event.id, type: event.type, redelivered: msg.fields.redelivered },
        'event handler failed',
      );
      ch.nack(msg, false, !msg.fields.redelivered);
    }
  }

  async close(): Promise<void> {
    this.closing = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const conn = this.conn;
    this.channel = null;
    this.conn = null;
    await conn?.close().catch(() => undefined);
  }
}
