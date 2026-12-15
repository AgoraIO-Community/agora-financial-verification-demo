import { NextRequest } from 'next/server';
import { readBankSnapshot } from '@/lib/bank-store';
import { subscribeBankChanges } from '@/lib/bank-storage';
import { bankRtmConfigured } from '@/lib/bank-events';
import { bankError, bankResponse } from '@/lib/bank-http';

export const runtime = 'nodejs';

function changes(sessionId: string, expiresAt: number, signal: AbortSignal) {
  let dispose: () => void;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let unsubscribe: (() => void) | undefined;
      let closed = false;
      const event = new TextEncoder().encode('data: changed\n\n');
      const notify = () => {
        if (!closed) controller.enqueue(event);
      };
      const close = () => {
        if (closed) return;
        dispose();
        controller.close();
      };
      const expiry = setTimeout(close, Math.max(0, expiresAt - Date.now()));
      dispose = () => {
        if (closed) return;
        closed = true;
        clearTimeout(expiry);
        signal.removeEventListener('abort', close);
        unsubscribe?.();
      };
      if (signal.aborted) return close();
      signal.addEventListener('abort', close, { once: true });
      try {
        unsubscribe = await subscribeBankChanges(sessionId, notify, close);
        if (closed) unsubscribe();
        else notify();
      } catch {
        close();
      }
    },
    cancel() { dispose(); },
  });

  return new Response(stream, { headers: {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  } });
}

export async function GET(request: NextRequest) {
  try {
    const snapshot = await readBankSnapshot(request.headers.get('x-demo-session') ?? '');
    if (request.headers.get('accept') === 'text/event-stream') {
      if (bankRtmConfigured()) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
      return changes(snapshot.sessionId, snapshot.expiresAt, request.signal);
    }
    return bankResponse({ ok: true, snapshot });
  } catch (error) {
    return bankError(error);
  }
}
