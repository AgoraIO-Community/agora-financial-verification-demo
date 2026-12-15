import { NextRequest } from 'next/server';
import { executeBankTool, BankError } from '@/lib/bank-store';
import { publishBankState } from '@/lib/bank-events';
import { bankBody, bankError, bankResponse, sameOrigin } from '@/lib/bank-http';
export const runtime = 'nodejs';
export async function POST(request: NextRequest) {
    try {
        sameOrigin(request);
        const body = await bankBody(request);
        if (typeof body.tool !== 'string' || !body.args || typeof body.args !== 'object' || Array.isArray(body.args))
            throw new BankError(400, 'invalid_request', 'Provide tool and args.');
        const token = request.headers.get('x-demo-session') ?? '';
        const result = await executeBankTool(token, body.tool, body.args as Record<string, unknown>);
        const uiNotified = await publishBankState(token, result.snapshot);
        return bankResponse({ ...result, uiNotified });
    }
    catch (e) {
        return bankError(e);
    }
}
