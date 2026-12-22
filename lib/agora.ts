import { AgoraClient } from 'agora-agents';
import { ConvoAITokenBuilder } from 'agora-token';
import { getBankInstructions } from './agent-config';
import type { BankSnapshot } from './bank-types';

export const TOKEN_LIFETIME_SECONDS = 600;

export function agentControlClient(operation: 'update' | 'stop') {
  const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
  const appCertificate = process.env.NEXT_AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) {
    throw new Error('Missing Agora configuration. Set NEXT_PUBLIC_AGORA_APP_ID and NEXT_AGORA_APP_CERTIFICATE.');
  }
  return new AgoraClient({
    appId,
    appCertificate,
    authToken: ConvoAITokenBuilder.buildToken(
      appId, appCertificate, operation, '0',
      TOKEN_LIFETIME_SECONDS, TOKEN_LIFETIME_SECONDS,
    ),
  });
}

export async function updateAgentVerification(agentId: string, snapshot: BankSnapshot) {
  try {
    const client = agentControlClient('update');
    const content = getBankInstructions(snapshot);
    // v3 PATCH /sessions/{id}: `messages` replaces the whole running context, including the
    // instructions and the conversation so far. Keep the refreshed instructions first and
    // carry the committed turns over so the agent does not lose the call history.
    const history = await client.sessions
      .history({ agentSessionId: agentId }, { timeoutInSeconds: 3, maxRetries: 0 })
      .then((h) => h.items.map(({ role, content }) => ({ role, content })))
      .catch(() => []);
    await client.sessions.update({
      agentSessionId: agentId,
      agent: { overrides: { messages: [{ role: 'system', content }, ...history] } },
    }, { timeoutInSeconds: 3, maxRetries: 0 });
  } catch {
    // Verification is already committed. The agent can still recover via getSessionState.
    console.warn('Could not refresh the voice agent’s verification instructions.');
  }
}
