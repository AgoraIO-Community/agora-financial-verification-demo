import { getAgentToolServerUrl } from '@/lib/agent-tools';
import { NextRequest } from 'next/server';
import { createBankSession, revokeBankSession, BankError } from '@/lib/bank-store';
import { bankBody, bankError, bankResponse, sameOrigin } from '@/lib/bank-http';
export const runtime = 'nodejs';
export async function POST(request: NextRequest) { try {
    sameOrigin(request);
    const body = await bankBody(request);
    if (body.scenario !== 'support' && body.scenario !== 'fraud-alert')
        throw new BankError(400, 'invalid_scenario', 'Choose card support or fraud alert.');
    if (process.env.VERCEL === '1') getAgentToolServerUrl();
    return bankResponse(await createBankSession(body.scenario));
}
catch (e) {
    return bankError(e);
} }
export async function DELETE(request: NextRequest) { try {
    sameOrigin(request);
    await revokeBankSession(request.headers.get('x-demo-session') ?? '');
    return bankResponse({ ok: true });
}
catch (e) {
    return bankError(e);
} }
