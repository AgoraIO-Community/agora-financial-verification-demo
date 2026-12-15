import { SCENARIO_KNOWLEDGE, BANK_FIXTURES, fixtureTransactions, type BankFixture } from './scenario-knowledge';
import { randomBytes, randomUUID, createHash, randomInt } from 'node:crypto';
import { type BankActionKind, type BankResult, type BankScenario, type BankSnapshot } from './bank-types';
type Entry = {
    snapshot: BankSnapshot;
    fixture: BankFixture;
    createdAt: number;
    channel?: string;
    requester?: string;
    agentId?: string;
    stoppedAgentId?: string;
    starting?: boolean;
    toolToken?: string;
    completed: Map<string, {
        input: string;
        result: BankResult;
    }>;
};
const globalStore = globalThis as typeof globalThis & {
    financialBank?: Map<string, Entry>; financialFixtureIndex?: number;
};
const entries = globalStore.financialBank ??= new Map<string, Entry>();
const TTL = 30 * 60000;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export class BankError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}
function cleanup() { for (const [key, entry] of entries)
    if (entry.snapshot.expiresAt <= Date.now())
        entries.delete(key); }
export function createBankSession(scenario: BankScenario, fixtureIndex?: number) {
    cleanup();
    if (entries.size >= 1000)
        throw new BankError(503, 'capacity', 'The demo is busy. Please try again shortly.');
    // Rotate curated scenarios from a random starting point so consecutive demos differ.
    const index = fixtureIndex ?? (globalStore.financialFixtureIndex ?? randomInt(BANK_FIXTURES.length));
    if (fixtureIndex === undefined) globalStore.financialFixtureIndex = (index + 1) % BANK_FIXTURES.length;
    const fixture = BANK_FIXTURES[index];
    if (!fixture) throw new BankError(400, 'invalid_fixture', 'Unknown fixture.');
    const createdAt = Date.now();
    const token = randomBytes(32).toString('base64url');
    const snapshot: BankSnapshot = { sessionId: randomUUID(), demoCustomer: { ...fixture.customer }, fixtureLabel: fixture.label, scenario, revision: 0, expiresAt: Date.now() + TTL,
        verification: { status: 'unverified', attemptsRemaining: 3 }, card: null, transactions: [], selectedTransactionId: null,
        travelNotice: null, case: null, handoff: null, pendingReview: null };
    entries.set(digest(token), { snapshot, fixture, createdAt, completed: new Map() });
    return { sessionToken: token, snapshot: structuredClone(snapshot) };
}
export function bankEntry(token: string, voice = false): Entry {
    cleanup();
    const entry = voice ? [...entries.values()].find(item => item.toolToken && digest(item.toolToken) === digest(token)) : entries.get(digest(token));
    if (!entry)
        throw new BankError(401, 'session_expired', 'This demo session has expired. Start a new session.');
    return entry;
}
export function readBankSnapshot(token: string) { return structuredClone(bankEntry(token).snapshot); }
export function revokeBankSession(token: string) { const e = bankEntry(token); if (e.agentId || e.starting)
    throw new BankError(409, 'call_active', 'End the voice call before resetting the demo.'); entries.delete(digest(token)); }
export function allocateBankIdentity(token: string, channel: string) {
    const entry = bankEntry(token);
    if (!entry.channel) { entry.channel = channel; entry.requester = String(randomInt(1000, 10_000_000)); }
    return { channel: entry.channel, uid: entry.requester! };
}
export function bindBankSession(token: string, channel: string, requester: string) {
    const entry = bankEntry(token);
    if (!entry.channel || entry.channel !== channel || entry.requester !== requester)
        throw new BankError(409, 'session_bound', 'Start a fresh demo for a different call.');
    if (entry.toolToken || entry.starting || entry.agentId || entry.stoppedAgentId)
        throw new BankError(409, 'call_started', 'This demo already has a voice call. Start a new session.');
    entry.starting = true;
    entry.channel = channel;
    entry.requester = requester;
    entry.toolToken = randomBytes(32).toString('base64url');
    return entry.toolToken;
}
export function setBankAgent(token: string, agentId: string) { const e = bankEntry(token); e.agentId = agentId; e.starting = false; }
export function markBankStopped(token: string) { const e = bankEntry(token); e.stoppedAgentId = e.agentId; delete e.agentId; delete e.toolToken; e.starting = false; }
export function markBankStartUncertain(token: string) { const e = bankEntry(token); delete e.toolToken; }
function str(args: Record<string, unknown>, key: string, max = 240) {
    const v = args[key];
    if (typeof v !== 'string' || !v.trim() || v.trim().length > max || /^\{\{/.test(v))
        throw new BankError(400, 'invalid_input', `Provide a valid ${key}.`);
    return v.trim();
}
export function executeBankTool(token: string, tool: string, args: Record<string, unknown>, voice = false): BankResult {
    const entry = bankEntry(token, voice);
    const s = entry.snapshot;
    const result = (code: string, message: string, ok = true): BankResult => ({ ok, code, message, snapshot: structuredClone(s) });
    const changed = () => { s.revision++; };
    if (tool === 'get_session_state')
        return result('state', 'Current server-confirmed demo state.');
    if (tool === 'verify_demo_customer') {
        if (s.verification.status === 'locked-out')
            return result('locked_out', 'Three checks failed. Start a new demo session.', false);
        if (s.verification.status === 'verified')
            return result('verified', 'The fictional profile is already verified.');
        const name = str(args, 'name', 80);
        const dob = str(args, 'dateOfBirth', 10);
        const suffix = str(args, 'cardLastFour', 8).replace(/\s/g, '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !/^\d{4}$/.test(suffix))
            throw new BankError(400, 'invalid_input', 'Use the sample birth date YYYY-MM-DD and four card digits.');
        const matches = name.toLowerCase() === entry.fixture.customer.name.toLowerCase() && dob === entry.fixture.customer.dateOfBirth && suffix === entry.fixture.customer.cardLastFour;
        if (matches) {
            s.verification.status = 'verified';
            s.card = { lastFour: suffix, holder: entry.fixture.customer.name, status: 'active' };
        }
        else {
            s.verification.attemptsRemaining--;
            if (!s.verification.attemptsRemaining)
                s.verification.status = 'locked-out';
        }
        changed();
        return result(matches ? 'verified' : s.verification.status === 'locked-out' ? 'locked_out' : 'verification_failed', matches ? 'Fictional profile verified.' : 'The demo profile did not match. Use the sample details shown on screen.', matches);
    }
    if (s.verification.status !== 'verified')
        throw new BankError(403, 'verification_required', 'Verify the fictional customer first.');
    if (tool === 'get_card_summary')
        return result('card', 'Current simulated card status.');
    if (tool === 'get_recent_transactions' || tool === 'get_flagged_transaction') {
        if (!s.transactions.length) {
            s.transactions = fixtureTransactions(entry.fixture, entry.createdAt);
            changed();
        }
        if (tool === 'get_recent_transactions' && s.selectedTransactionId !== null) {
            s.selectedTransactionId = null; s.pendingReview = null; changed();
        }
        if (tool === 'get_flagged_transaction' && s.selectedTransactionId !== 'txn-flagged') {
            s.selectedTransactionId = 'txn-flagged';
            changed();
        }
        return result('transactions', 'Retrieved fictional transaction records.');
    }
    if (tool === 'select_transaction') {
        const id = str(args, 'transactionId');
        if (!s.transactions.some(t => t.id === id))
            throw new BankError(400, 'transaction_required', 'Retrieve transactions before selecting one.');
        if (s.selectedTransactionId !== id) {
            s.selectedTransactionId = id;
            s.pendingReview = null;
            changed();
        }
        return result('selected', 'Selected the server-confirmed purchase.');
    }
    if (tool === 'record_transaction_response') {
        const id = str(args, 'transactionId');
        const transaction = s.transactions.find(t => t.id === id);
        if (!transaction)
            throw new BankError(400, 'transaction_required', 'Retrieve and choose a transaction first.');
        if (typeof args.recognized !== 'boolean')
            throw new BankError(400, 'invalid_input', 'recognized must be a boolean.');
        transaction.response = args.recognized ? 'recognized' : 'unrecognized';
        s.selectedTransactionId = id;
        s.pendingReview = null;
        changed();
        return result('response_recorded', args.recognized ? 'Recorded as recognized. Existing card locks or cases are unchanged.' : 'Recorded as unrecognized. Offer a card lock and case; request confirmation before executing.');
    }
    if (tool === 'confirm_bank_action') {
        const reviewId = str(args, 'reviewId');
        const decision = str(args, 'decision');
        if (!['confirm', 'decline'].includes(decision))
            throw new BankError(400, 'invalid_input', 'Choose confirm or decline.');
        const input = JSON.stringify({ reviewId, decision });
        const prior = entry.completed.get(reviewId);
        if (prior) {
            if (prior.input !== input)
                throw new BankError(409, 'decision_conflict', 'This review was already completed with another decision.');
            return { ...prior.result, snapshot: structuredClone(s) };
        }
        const review = s.pendingReview;
        if (!review || review.id !== reviewId || review.expiresAt <= Date.now() || review.revision !== s.revision)
            throw new BankError(409, 'review_expired', 'The action review changed or expired. Prepare it again and confirm the current details.');
        if (decision === 'confirm') {
            if (review.kind === 'lock_card' || review.kind === 'lock_card_and_open_case') {
                s.card!.status = 'locked';
                s.travelNotice = null;
            }
            if (review.kind === 'lock_card_and_open_case' && !s.case)
                s.case = { reference: 'CASE-' + randomUUID().slice(0, 8).toUpperCase(), transactionId: review.args.transactionId, status: 'open' };
            if (review.kind === 'set_travel_notice') {
                if (s.card!.status !== 'active')
                    throw new BankError(409, 'card_locked', 'A locked card cannot receive a travel notice.');
                s.travelNotice = { destination: review.args.destination, returnDate: review.args.returnDate };
            }
            if (review.kind === 'request_specialist_handoff')
                s.handoff = { reference: 'HELP-' + randomUUID().slice(0, 8).toUpperCase(), queue: 'Card specialist', reason: review.args.reason, summary: review.args.summary };
        }
        s.pendingReview = null;
        changed();
        const completed = result(decision === 'confirm' ? 'completed' : 'declined', decision === 'confirm' ? 'The simulated action is complete. Refer to the returned record; no real bank or staff was contacted.' : 'Declined. No account action was taken.');
        entry.completed.set(reviewId, { input, result: completed });
        return completed;
    }
    if (!['lock_card', 'lock_card_and_open_case', 'set_travel_notice', 'request_specialist_handoff'].includes(tool))
        throw new BankError(404, 'unknown_tool', 'Unknown bank tool.');
    let summary = '';
    let values: Record<string, string> = {};
    if (tool === 'lock_card') {
        if (s.card!.status === 'locked')
            return result('already_completed', 'The demo card is already locked.');
        summary = `Lock your demo card ending ${s.card!.lastFour}.`;
    }
    if (tool === 'lock_card_and_open_case') {
        const transactionId = str(args, 'transactionId');
        const t = s.transactions.find(t => t.id === transactionId);
        if (!t || t.response !== 'unrecognized')
            throw new BankError(409, 'response_required', 'First retrieve the purchase and record that the customer did not recognize it.');
        if (s.case) {
            if (s.case.transactionId !== transactionId)
                throw new BankError(409, 'case_exists', 'This single-case demo already has an open case.');
            return result('already_completed', 'A case already exists for this transaction.');
        }
        values = { transactionId };
        summary = `Lock your demo card and open a case for ${t.merchant}, USD ${t.amount.toFixed(2)}.`;
    }
    if (tool === 'set_travel_notice') {
        if (s.card!.status === 'locked')
            throw new BankError(409, 'card_locked', 'A locked card cannot receive a travel notice.');
        const destination = str(args, 'destination', 80);
        const returnDate = str(args, 'returnDate', 10);
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
        const date = Date.parse(returnDate + 'T00:00:00Z');
        const days = (date - Date.parse(today + 'T00:00:00Z')) / 86400000;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate) || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== returnDate || days < 0 || days > SCENARIO_KNOWLEDGE.maximumTravelDays)
            throw new BankError(400, 'invalid_date', 'Return date must be today through 90 days from today.');
        values = { destination, returnDate };
        summary = `Save a demo travel notice for ${destination} through ${returnDate}.`;
    }
    if (tool === 'request_specialist_handoff') {
        values = { reason: str(args, 'reason'), summary: str(args, 'summary', 500) };
        summary = `Record a simulated card-specialist handoff: ${values.reason}. No real callback is scheduled.`;
    }
    if (s.pendingReview?.kind === tool && JSON.stringify(s.pendingReview.args) === JSON.stringify(values) && s.pendingReview.expiresAt > Date.now() && s.pendingReview.revision === s.revision)
        return result('confirmation_required', s.pendingReview.summary);
    changed();
    s.pendingReview = { id: randomUUID(), kind: tool as BankActionKind, args: values, summary, revision: s.revision, expiresAt: Date.now() + 5 * 60000 };
    return result('confirmation_required', summary + ' Ask for explicit confirmation, then call confirm_bank_action.');
}
