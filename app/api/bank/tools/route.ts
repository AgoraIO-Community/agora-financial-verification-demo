import { NextRequest } from 'next/server';
import { executeBankTool, BankError } from '@/lib/bank-store';
import { publishBankState } from '@/lib/bank-events';
import { bankBody, bankError, bankResponse } from '@/lib/bank-http';
export const runtime = 'nodejs';
export async function POST(request: NextRequest) {
    try {
        const body = await bankBody(request);
        const { tool, ...args } = body;
        if (typeof tool !== 'string')
            throw new BankError(400, 'invalid_request', 'Provide a tool.');
        const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
        const result = await executeBankTool(token, tool, args, true);
        const uiNotified = await publishBankState(token, result.snapshot, true);
        return bankResponse({ ...result, uiNotified });
    }
    catch (e) {
        return bankError(e);
    }
}
