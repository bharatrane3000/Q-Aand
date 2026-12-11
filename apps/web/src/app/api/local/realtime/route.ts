import { NextRequest, NextResponse } from 'next/server';
import {
  pollRealtimeEvents,
  subscribeRealtimeEvents,
} from '@/lib/local-backend/realtime';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('mode');
  if (mode === 'poll') {
    const since = Number(request.nextUrl.searchParams.get('since') ?? 0);
    return NextResponse.json(pollRealtimeEvents(Number.isFinite(since) ? since : 0));
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream closed
        }
      };

      send(': connected\n\n');
      const unsub = subscribeRealtimeEvents((ev) => {
        send(`data: ${JSON.stringify(ev)}\n\n`);
      });
      const heartbeat = setInterval(() => {
        send(': ping\n\n');
      }, 20000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsub();
      };
    },
    cancel() {
      cleanup?.();
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
