import { AgoraClient, Area } from 'agora-agents';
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
    area: Area.US,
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
    await client.agents.update({
      appid: client.appId,
      agentId,
      properties: { llm: { system_messages: [{ role: 'system', content }] } },
    }, { timeoutInSeconds: 3, maxRetries: 0 });
  } catch {
    // Verification is already committed. The agent can still recover via get_session_state.
    console.warn('Could not refresh the voice agent’s verification instructions.');
  }
}
