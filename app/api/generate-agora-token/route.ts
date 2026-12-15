import { randomBytes } from 'node:crypto';
import { allocateBankIdentity, bankEntry, BankError } from '@/lib/bank-store';
import { bankError, bankResponse } from '@/lib/bank-http';
import { channelCode } from '@/lib/cli-channel-code.mjs';
import { readFile } from 'node:fs/promises';
import { NextRequest } from 'next/server';
import { RtcTokenBuilder, RtcRole } from 'agora-token';
import { TOKEN_LIFETIME_SECONDS } from '@/lib/agora';

async function generateChannelName(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const recorded = await readFile('.agora-demo-install-time', 'utf8').catch(() => '');
  const installedAt = recorded.trim();
  const timestampSeconds = /^[1-9]\d{9}$/.test(installedAt) && Number(installedAt) <= now
    ? installedAt
    : now;
  const random = randomBytes(16).toString('hex');
  const code = await channelCode();
  return `bank-${timestampSeconds}-${code ? code + '-' : ''}${random}`;
}

export async function GET(request: NextRequest) {
  // console.log('Generating Agora token...');
  const APP_ID = process.env.NEXT_PUBLIC_AGORA_APP_ID;
  const APP_CERTIFICATE = process.env.NEXT_AGORA_APP_CERTIFICATE;

  if (!APP_ID || !APP_CERTIFICATE) {
    return bankResponse({ error: 'Agora credentials are not set' }, 500);
  }

  try {
    const bankToken = request.headers.get('x-demo-session') ?? '';
    bankEntry(bankToken);
    if (request.nextUrl.searchParams.has('uid') || request.nextUrl.searchParams.has('channel')) {
      throw new BankError(400, 'identity_override', 'UID and channel are allocated by the demo session; omit query overrides.');
    }
    const identity = allocateBankIdentity(bankToken, await generateChannelName());
    const uid = identity.uid;
    const channelName = identity.channel;
    // console.log('Building RTC+RTM token: uid =', uid, 'channel =', channelName);
    const token = RtcTokenBuilder.buildTokenWithRtm(
      APP_ID,
      APP_CERTIFICATE,
      channelName,
      uid.toString(),
      RtcRole.PUBLISHER,
      TOKEN_LIFETIME_SECONDS,
      TOKEN_LIFETIME_SECONDS,
    );
    // console.log('Token generated successfully (RTC + RTM)');

    return bankResponse({
      token,
      uid: uid.toString(),
      channel: channelName,
    });
  } catch (error) {
    return bankError(error);
  }
}
