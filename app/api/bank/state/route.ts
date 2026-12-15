import { NextRequest } from 'next/server';
import { readBankSnapshot } from '@/lib/bank-store';
import { bankError, bankResponse } from '@/lib/bank-http';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) { try {
    return bankResponse({ ok: true, snapshot: readBankSnapshot(request.headers.get('x-demo-session') ?? '') });
}
catch (e) {
    return bankError(e);
} }
