import { NextRequest, NextResponse } from 'next/server';
import { V3Error } from 'agora-agents';
import { agentControlClient } from '@/lib/agora';
import { StopConversationRequest } from '@/types/conversation';

import { beginBankStop, BankError, markBankStopped } from '@/lib/bank-store';
import { bankError, sameOrigin } from '@/lib/bank-http';

function isSessionAlreadyStoppingOrStopped(error: unknown): boolean {
  if (!(error instanceof V3Error)) return false;
  // 404 TaskNotFound: the session is gone. Any other 404 (for example an unknown project) is a real failure.
  if (error.statusCode === 404) return !error.reason || error.reason === 'TaskNotFound';
  // 409 TaskNotRunning / TaskConflict: the session already stopped or is stopping.
  return (
    error.statusCode === 409 &&
    (error.reason === 'TaskNotRunning' || error.reason === 'TaskConflict')
  );
}

export async function POST(request: NextRequest) {
  try {
    sameOrigin(request);
    const body: StopConversationRequest = await request.json();
    const { agent_id } = body;

    if (!agent_id) {
      return NextResponse.json(
        { error: 'agent_id is required' },
        { status: 400 },
      );
    }

    const shouldStop = await beginBankStop(body.bankSessionToken ?? '', agent_id);
    if (!shouldStop) return NextResponse.json({ success: true, state: 'already-stopped' });

    const client = agentControlClient('stop');
    try {
      // agent_id carries the v3 session ID returned by /api/invite-agent.
      await client.sessions.stop({ agentSessionId: agent_id });
    } catch (error) {
      if (isSessionAlreadyStoppingOrStopped(error)) {
        // Treat stop as idempotent: agent is already exiting (or gone).
        await markBankStopped(body.bankSessionToken!);
        return NextResponse.json({ success: true, state: 'already-stopping' });
      }
      throw error;
    }

    await markBankStopped(body.bankSessionToken!);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof BankError) return bankError(error);
    console.error('Error stopping conversation:', error instanceof Error ? error.message : 'Stop failed');
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to stop conversation',
      },
      { status: 500 },
    );
  }
}
