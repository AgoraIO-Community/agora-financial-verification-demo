import { NextRequest, NextResponse } from 'next/server';
import { BankError } from './bank-store';
export function bankResponse(body: unknown, status = 200) { return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } }); }
export function bankError(error: unknown) { return bankResponse({ ok: false, code: error instanceof BankError ? error.code : 'service_error', error: error instanceof BankError ? error.message : 'The demo service could not complete the request.' }, error instanceof BankError ? error.status : 500); }
export function sameOrigin(request: NextRequest) {
    const origin = request.headers.get('origin');
    const configured = process.env.AGENT_TOOL_SERVER_URL?.trim();
    const allowed = new Set([request.nextUrl.origin]);
    if (configured) {
        const url = URL.parse(configured);
        if (url?.protocol === 'https:')
            allowed.add(url.origin);
    }
    // Loopback aliases are equivalent only for a loopback request, never for public hosts.
    if (['localhost', '127.0.0.1'].includes(request.nextUrl.hostname)) {
        for (const host of ['localhost', '127.0.0.1']) {
            const alias = new URL(request.nextUrl.origin);
            alias.hostname = host;
            allowed.add(alias.origin);
        }
    }
    if (origin && !allowed.has(origin))
        throw new BankError(403, 'invalid_origin', 'Use the demo page to perform this action.');
}
export async function bankBody(request: NextRequest): Promise<Record<string, unknown>> {
    const text = await request.text();
    if (text.length > 8192)
        throw new BankError(413, 'request_too_large', 'Request is too large.');
    let body: unknown;
    try {
        body = JSON.parse(text);
    }
    catch {
        throw new BankError(400, 'invalid_json', 'Invalid JSON request.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new BankError(400, 'invalid_request', 'Expected a JSON object.');
    return body as Record<string, unknown>;
}
