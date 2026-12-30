import type { EventEnvelope } from '@masaqy/contracts';
import {
  OutboxRelay,
  outboxEvent,
  type OutboxRow,
  type OutboxStore,
  type Publisher,
} from './outbox';

class MemoryStore implements OutboxStore {
  rows: (OutboxRow & { published: boolean; attempts: number; error: string })[] = [];
  add(type: string, at: number) {
    const e = outboxEvent('cms.form.submitted', { formId: `f${at}`, kind: 'contact' });
    this.rows.push({
      ...e,
      type,
      createdAt: new Date(at),
      published: false,
      attempts: 0,
      error: '',
    });
    return e.id;
  }
  async pending(limit: number) {
    return this.rows.filter((r) => !r.published).slice(0, limit);
  }
  async markPublished(ids: string[]) {
    for (const r of this.rows) if (ids.includes(r.id)) r.published = true;
  }
  async markFailed(id: string, error: string) {
    const r = this.rows.find((x) => x.id === id)!;
    r.attempts++;
    r.error = error;
  }
}

class FakeBus implements Publisher {
  ready = true;
  sent: EventEnvelope[] = [];
  failOn: string | null = null;
  async publish(e: EventEnvelope) {
    if (e.id === this.failOn) throw new Error('nack');
    this.sent.push(e);
  }
}

describe('OutboxRelay', () => {
  it('publishes oldest first, with the envelope filled in, and marks rows only after a confirm', async () => {
    const store = new MemoryStore();
    const bus = new FakeBus();
    const a = store.add('cms.form.submitted', 1000);
    const b = store.add('cms.form.submitted', 2000);
    const relay = new OutboxRelay(store, bus, { source: 'test' });

    expect(await relay.tick()).toBe(2);
    expect(bus.sent.map((e) => e.id)).toEqual([a, b]);
    expect(bus.sent[0]).toMatchObject({
      type: 'cms.form.submitted',
      source: 'test',
      occurredAt: new Date(1000).toISOString(),
      payload: { formId: 'f1000', kind: 'contact' },
    });
    expect(await relay.tick()).toBe(0);
  });

  it('stops at a failure to keep order, records it, and retries on the next pass', async () => {
    const store = new MemoryStore();
    const bus = new FakeBus();
    const a = store.add('cms.form.submitted', 1);
    const b = store.add('cms.form.submitted', 2);
    const c = store.add('cms.form.submitted', 3);
    bus.failOn = b;
    const relay = new OutboxRelay(store, bus, { source: 'test' });

    expect(await relay.tick()).toBe(1);
    expect(bus.sent.map((e) => e.id)).toEqual([a]);
    expect(store.rows.find((r) => r.id === b)).toMatchObject({
      attempts: 1,
      error: 'nack',
      published: false,
    });
    expect(store.rows.find((r) => r.id === c)!.published).toBe(false);

    bus.failOn = null;
    expect(await relay.tick()).toBe(2);
    expect(bus.sent.map((e) => e.id)).toEqual([a, b, c]);
  });

  it('does nothing while the broker is down', async () => {
    const store = new MemoryStore();
    const bus = new FakeBus();
    store.add('cms.form.submitted', 1);
    bus.ready = false;
    const relay = new OutboxRelay(store, bus, { source: 'test' });
    expect(await relay.tick()).toBe(0);
    expect(store.rows[0]!.attempts).toBe(0);
  });
});
