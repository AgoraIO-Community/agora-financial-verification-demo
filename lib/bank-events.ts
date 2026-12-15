import { notifyBankChange } from './bank-storage';
import { bankChannel } from './bank-store';
import type { BankSnapshot } from './bank-types';
export function bankRtmConfigured() { return Boolean(process.env.AGORA_CUSTOMER_ID?.trim() && process.env.AGORA_CUSTOMER_SECRET?.trim() && process.env.NEXT_PUBLIC_AGORA_APP_ID?.trim()); }
export async function publishBankState(token: string, snapshot: BankSnapshot, voice = false) {
    try {
        if (!bankRtmConfigured()) return voice && await notifyBankChange(snapshot.sessionId);
        const channel = await bankChannel(token, voice);
        if (!channel) return false;
        const auth = Buffer.from(process.env.AGORA_CUSTOMER_ID + ':' + process.env.AGORA_CUSTOMER_SECRET).toString('base64');
        const response = await fetch('https://api.agora.io/dev/v2/project/' + encodeURIComponent(process.env.NEXT_PUBLIC_AGORA_APP_ID!) + '/rtm/users/bank-server/channel_messages', {
            method: 'POST', redirect: 'error', headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel_name: channel, payload: JSON.stringify({ type: 'bank.state', snapshot }) }), signal: AbortSignal.timeout(4000),
        });
        const body = await response.json().catch(() => null);
        return response.ok && body?.result === 'success';
    }
    catch {
        return false;
    }
}
