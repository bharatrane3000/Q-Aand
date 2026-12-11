import { EventEmitter } from 'node:events';

export interface RealtimeEventItem {
  seq: number;
  table: string;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  record: Record<string, unknown>;
  ts: number;
}

interface GlobalRealtimeState {
  __globalqaRealtime?: {
    emitter: EventEmitter;
    buffer: RealtimeEventItem[];
    seq: number;
  };
}

const g = globalThis as unknown as GlobalRealtimeState;

function getBus() {
  if (!g.__globalqaRealtime) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    g.__globalqaRealtime = { emitter, buffer: [], seq: 0 };
  }
  return g.__globalqaRealtime;
}

export function emitRealtimeEvent(
  table: string,
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
  record: Record<string, unknown>
): void {
  const bus = getBus();
  const item: RealtimeEventItem = {
    seq: ++bus.seq,
    table,
    eventType,
    record,
    ts: Date.now(),
  };
  bus.buffer.push(item);
  if (bus.buffer.length > 250) {
    bus.buffer.splice(0, bus.buffer.length - 250);
  }
  bus.emitter.emit('event', item);
}

export function subscribeRealtimeEvents(cb: (item: RealtimeEventItem) => void): () => void {
  const bus = getBus();
  bus.emitter.on('event', cb);
  return () => bus.emitter.off('event', cb);
}

export function pollRealtimeEvents(sinceSeq: number): {
  seq: number;
  events: RealtimeEventItem[];
} {
  const bus = getBus();
  const events =
    sinceSeq > 0 ? bus.buffer.filter((e) => e.seq > sinceSeq) : [];
  return { seq: bus.seq, events };
}
