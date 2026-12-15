import type { LlmTool } from 'agora-agents';
export function getAgentToolServerUrl() {
    const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    const value = process.env.AGENT_TOOL_SERVER_URL?.trim()
        || (productionHost && process.env.VERCEL_ENV === 'production' ? 'https://' + productionHost : '');
    if (!value)
        throw new Error('Run pnpm dev:voice locally or set AGENT_TOOL_SERVER_URL to this app’s public HTTPS origin.');
    const url = URL.parse(value);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/')
        throw new Error('AGENT_TOOL_SERVER_URL must be an HTTPS origin without a path, query or credentials.');
    return url.origin;
}
export function getScenarioTools(baseUrl?: string, token?: string): LlmTool[] {
    if (!baseUrl || !token)
        return [];
    const text = (description: string) => ({ type: 'string', description });
    const tool = (name: string, description: string, properties: Record<string, unknown> = {}): LlmTool => ({
        type: 'function', function: { name, description, parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } },
        server: { method: 'POST', url: new URL('/api/bank/tools', baseUrl).href, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: { tool: name, ...Object.fromEntries(Object.keys(properties).map(key => [key, '{{args.' + key + '}}'])) } },
    });
    return [
        tool('get_session_state', 'Read server verificationStatus after screen actions or when uncertain. Verified callers stay verified across requests. Only reviewStatus pending needs confirmation. Acknowledge completed or declined decisions once.'),
        tool('verify_demo_customer', 'Only for unverified callers who supplied all three sample details by voice. Never repeat after screen or voice verification. A failed valid check consumes one of three attempts.', { name: text('Fictional full name'), dateOfBirth: text('Fictional birth date YYYY-MM-DD'), cardLastFour: text('Four demo digits') }),
        tool('get_card_summary', 'Read the verified fictional card status.'),
        tool('get_recent_transactions', 'Retrieve fictional recent transactions after verification.'),
        tool('get_flagged_transaction', 'Retrieve the fraud-alert purchase after verification.'),
        tool('select_transaction', 'Select a retrieved transaction to discuss or show its detail card.', { transactionId: text('Exact retrieved transaction ID') }),
        tool('record_transaction_response', 'Use once for a purchase response or follow-up. This is the only way to prepare a case. It records the answer and prepares one review for the requested action. Wait for confirmation before execution.', {
            transactionId: text('Exact transaction ID from retrieval'),
            recognized: { type: 'boolean', description: 'True if the caller recognizes the purchase, false if they deny it.' },
            requestedAction: {
                type: 'string', enum: ['record_only', 'lock_card', 'lock_and_open_case'],
                description: 'Default to record_only, including when the caller denies a purchase. Choose lock_card or lock_and_open_case only for an explicit request for those actions.',
            },
        }),
        tool('lock_card', 'Prepare a standalone lock for a lost card. For a disputed transaction use record_transaction_response instead.'),
        tool('set_travel_notice', 'Prepare a travel notice for review; cannot apply to a locked card. Read the summary and wait for confirmation.', { destination: text('Destination supplied by the caller'), returnDate: text('New York local return date YYYY-MM-DD, within 90 days') }),
        tool('request_specialist_handoff', 'Prepare a simulated specialist request. This cannot lock a card or open a case. Never claim an actual transfer or callback. Read the summary and wait for confirmation.', { reason: text('Brief reason for staff assistance'), summary: text('Concise caller-approved issue summary; no raw transcript') }),
        tool('confirm_bank_action', 'Execute or decline the CURRENT server review only after a subsequent explicit customer answer. Never call in the same turn as preparing the review. A conditional, uncertain or changed request is not confirmation; prepare revised details instead.', { reviewId: text('Exact ID of the latest pendingReview'), decision: { type: 'string', enum: ['confirm', 'decline'] } }),
    ];
}
