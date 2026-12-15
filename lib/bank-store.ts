import { SCENARIO_KNOWLEDGE, BANK_FIXTURES, fixtureTransactions, type BankFixture } from './scenario-knowledge';
import { randomBytes, randomUUID, createHash, randomInt } from 'node:crypto';
import { type BankActionKind, type BankResult, type BankScenario, type BankSnapshot } from './bank-types';
import { BankError, insertSession, loadSession, nextFixture, replaceSession } from './bank-storage';
import { updateAgentVerification } from './agora';
export { BankError } from './bank-storage';

type Entry = {
    snapshot: BankSnapshot;
    fixture: BankFixture;
    createdAt: number;
    channel?: string;
    requester?: string;
    agentId?: string;
    stoppedAgentId?: string;
    starting?: boolean;
    toolDigest?: string;
    completed: Record<string, string>;
    lastDecision?: { kind: BankActionKind; decision: 'confirm' | 'decline'; revision: number };
};
const TTL = 30 * 60000;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function createBankSession(scenario: BankScenario, fixtureIndex?: number) {
    const index = fixtureIndex ?? await nextFixture(BANK_FIXTURES.length);
    const fixture = BANK_FIXTURES[index];
    if (!fixture) throw new BankError(400, 'invalid_fixture', 'Unknown fixture.');
    const createdAt = Date.now();
    const token = randomBytes(32).toString('base64url');
    const snapshot: BankSnapshot = { sessionId: randomUUID(), demoCustomer: { ...fixture.customer }, fixtureLabel: fixture.label, scenario, revision: 0, expiresAt: Date.now() + TTL,
        verification: { status: 'unverified', attemptsRemaining: 3 }, card: null, transactions: [], selectedTransactionId: null,
        travelNotice: null, case: null, handoff: null, pendingReview: null };
    const entry: Entry = { snapshot, fixture, createdAt, completed: {} };
    await insertSession(digest(token), JSON.stringify(entry), snapshot.expiresAt);
    return { sessionToken: token, snapshot };
}

function expired(): never {
    throw new BankError(401, 'session_expired', 'This demo session has expired. Start a new session.');
}

// Only synchronous state transitions may run here. A concurrent write retries
// against fresh state, so publish events and invoke Agora after this returns.
async function transact<T>(token: string, apply: (entry: Entry) => T, voice = false, revoke = false): Promise<T> {
    if (!token || typeof token !== 'string') expired();
    const key = voice ? token.split('.')[0] : digest(token);
    if (!/^[a-f0-9]{64}$/.test(key)) expired();
    for (let attempt = 0; attempt < 12; attempt++) {
        const json = await loadSession(key);
        if (!json) expired();
        const entry: Entry = JSON.parse(json);
        if (entry.snapshot.expiresAt <= Date.now() || (voice && entry.toolDigest !== digest(token))) expired();
        const review = entry.snapshot.pendingReview;
        if (review && review.expiresAt <= Date.now()) {
            entry.snapshot.pendingReview = null;
            entry.snapshot.revision++;
        }
        const value = apply(entry);
        const next = revoke ? null : JSON.stringify(entry);
        if (next === json || await replaceSession(key, json, next)) return value;
    }
    throw new BankError(409, 'session_busy', 'The session changed. Please try again.');
}

export function readBankSnapshot(token: string) {
    return transact(token, entry => entry.snapshot);
}

export function revokeBankSession(token: string) {
    return transact(token, entry => {
        if (entry.agentId || entry.starting)
            throw new BankError(409, 'call_active', 'End the voice call before resetting the demo.');
    }, false, true);
}

export function allocateBankIdentity(token: string, channel: string, requester?: string) {
    return transact(token, entry => {
        if (!entry.channel) {
            entry.channel = channel;
            entry.requester = requester ?? String(randomInt(1000, 10_000_000));
        }
        return { channel: entry.channel, uid: entry.requester! };
    });
}

export function bindBankSession(token: string, channel: string, requester: string) {
    return transact(token, entry => {
        if (!entry.channel || entry.channel !== channel || entry.requester !== requester)
            throw new BankError(409, 'session_bound', 'Start a fresh demo for a different call.');
        if (entry.toolDigest || entry.starting || entry.agentId || entry.stoppedAgentId)
            throw new BankError(409, 'call_started', 'This demo already has a voice call. Start a new session.');
        const capability = digest(token) + '.' + randomBytes(32).toString('base64url');
        entry.starting = true;
        entry.toolDigest = digest(capability);
        return capability;
    });
}

export function setBankAgent(token: string, agentId: string) {
    return transact(token, entry => {
        entry.agentId = agentId;
        entry.starting = false;
        return entry.snapshot;
    });
}

export function beginBankStop(token: string, agentId: string) {
    return transact(token, entry => {
        if (entry.stoppedAgentId === agentId) return false;
        if (entry.agentId !== agentId) throw new BankError(403, 'agent_mismatch', 'This voice call belongs to a different session.');
        delete entry.toolDigest;
        return true;
    });
}

export function markBankStopped(token: string) {
    return transact(token, entry => {
        if (entry.agentId) entry.stoppedAgentId = entry.agentId;
        delete entry.agentId;
        delete entry.toolDigest;
        entry.starting = false;
    });
}

export function markBankStartUncertain(token: string) {
    return transact(token, entry => { delete entry.toolDigest; });
}

function str(args: Record<string, unknown>, key: string, max = 240) {
    const v = args[key];
    if (typeof v !== 'string' || !v.trim() || v.trim().length > max || /^\{\{/.test(v))
        throw new BankError(400, 'invalid_input', `Provide a valid ${key}.`);
    return v.trim();
}
export async function executeBankTool(token: string, tool: string, args: Record<string, unknown>, voice = false) {
    const { result, agentId } = await transact(token, entry => {
        const before = entry.snapshot.verification.status;
        const result = execute(entry, tool, args);
        const changed = result.verificationStatus !== before;
        return { result, agentId: changed && entry.toolDigest ? entry.agentId : undefined };
    }, voice);
    // Both input paths commit the same one-way transition. Notify only after a successful write.
    if (agentId) await updateAgentVerification(agentId, result.snapshot);
    return result;
}

export function bankChannel(token: string, voice: boolean) {
    return transact(token, entry => entry.channel, voice);
}

const completedActions: Record<BankActionKind, string> = {
    lock_card: 'The demo card is locked.',
    lock_card_and_open_case: 'The demo card is locked and the case is open.',
    set_travel_notice: 'The travel notice is saved.',
    request_specialist_handoff: 'The simulated specialist request is recorded.',
};

function describeReview({ snapshot, lastDecision }: Entry): {
    status: BankResult['reviewStatus']; kind?: BankActionKind; message: string;
} {
    if (snapshot.pendingReview) {
        return { status: 'pending', kind: snapshot.pendingReview.kind, message: snapshot.pendingReview.summary };
    }
    if (lastDecision?.revision === snapshot.revision) {
        const { kind, decision } = lastDecision;
        if (decision === 'decline') {
            return { status: 'declined', kind, message: 'The customer declined this action. The review is closed.' };
        }
        return { status: 'completed', kind, message: completedActions[kind] + ' The customer has already confirmed.' };
    }
    return { status: 'none', message: verificationMessage(snapshot) };
}

function verificationMessage(snapshot: BankSnapshot) {
    if (snapshot.verification.status === 'locked-out') return 'Three checks failed. Start a new demo session.';
    if (snapshot.verification.status === 'unverified') return 'The sample profile still requires verification.';
    if (snapshot.scenario === 'fraud-alert' && !snapshot.transactions.length)
        return 'Identity verified for this entire session. Call get_flagged_transaction now and ask about that purchase.';
    return 'Identity verified for this entire session. Skip identity questions and proceed with the requested service.';
}

function execute(entry: Entry, tool: string, args: Record<string, unknown>): BankResult {
    const s = entry.snapshot;
    const result = (code: string, message: string, ok = true): BankResult => ({
        ok, code, verificationStatus: s.verification.status, message, snapshot: structuredClone(s),
    });
    const changed = () => {
        s.pendingReview = null;
        s.revision++;
    };
    if (tool === 'get_session_state') {
        const { status, kind, message } = describeReview(entry);
        return { ...result('state', message), reviewStatus: status, actionKind: kind };
    }
    if (tool === 'verify_demo_customer') {
        if (s.verification.status === 'locked-out')
            return result('locked_out', verificationMessage(s), false);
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
        if (s.verification.status === 'locked-out')
            return result('locked_out', verificationMessage(s), false);
        return matches ? result('verified', verificationMessage(s))
            : result('verification_failed', 'The demo profile did not match. Use the sample details shown on screen.', false);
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
            s.selectedTransactionId = null; changed();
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
            changed();
        }
        return result('selected', 'Selected the server-confirmed purchase.');
    }
    const revisionBeforeAction = s.revision;
    let action = tool;
    if (tool === 'record_transaction_response') {
        const id = str(args, 'transactionId');
        const transaction = s.transactions.find(t => t.id === id);
        if (!transaction)
            throw new BankError(400, 'transaction_required', 'Retrieve and choose a transaction first.');
        if (typeof args.recognized !== 'boolean')
            throw new BankError(400, 'invalid_input', 'recognized must be a boolean.');
        // Older tools and the on-screen buttons only record the caller's answer.
        const requested = args.requestedAction === undefined ? 'record_only' : args.requestedAction;
        if (requested !== 'record_only' && requested !== 'lock_card' && requested !== 'lock_and_open_case')
            throw new BankError(400, 'invalid_input', 'Choose a supported purchase action.');
        if (args.recognized && requested !== 'record_only')
            throw new BankError(400, 'invalid_input', 'A recognized purchase cannot request a dispute action.');
        const response = args.recognized ? 'recognized' : 'unrecognized';
        if (transaction.response !== response || s.selectedTransactionId !== id) {
            transaction.response = response;
            s.selectedTransactionId = id;
            changed();
        }
        if (requested === 'record_only')
            return result('response_recorded', args.recognized ? 'Recorded as recognized. Existing card locks or cases are unchanged.' : 'Recorded as unrecognized. Offer a card lock and case if needed. Wait for the caller to request an action.');
        action = requested === 'lock_and_open_case' ? 'lock_card_and_open_case' : 'lock_card';
    }
    if (tool === 'confirm_bank_action') {
        const reviewId = str(args, 'reviewId');
        const decision = str(args, 'decision');
        if (decision !== 'confirm' && decision !== 'decline')
            throw new BankError(400, 'invalid_input', 'Choose confirm or decline.');
        const completed = () => decision === 'confirm'
            ? result('completed', 'The simulated action is complete. Refer to the returned record; no real bank or staff was contacted.')
            : result('declined', 'Declined. No account action was taken.');
        if (Object.hasOwn(entry.completed, reviewId)) {
            if (entry.completed[reviewId] !== decision)
                throw new BankError(409, 'decision_conflict', 'This review was already completed with another decision.');
            return completed();
        }
        const review = s.pendingReview;
        if (!review || review.id !== reviewId || review.expiresAt <= Date.now() || review.revision !== s.revision)
            throw new BankError(409, 'review_expired', 'The review changed or expired. Call get_session_state and wait for a fresh answer before confirming a different review.');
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
        changed();
        entry.lastDecision = { kind: review.kind, decision, revision: s.revision };
        entry.completed[reviewId] = decision;
        return completed();
    }
    if (!['lock_card', 'lock_card_and_open_case', 'set_travel_notice', 'request_specialist_handoff'].includes(action))
        throw new BankError(404, 'unknown_tool', 'Unknown bank tool.');
    let summary = '';
    let values: Record<string, string> = {};
    if (action === 'lock_card') {
        if (s.card!.status === 'locked')
            return result('already_completed', 'The demo card is already locked.');
        summary = `Lock your demo card ending ${s.card!.lastFour}.`;
    }
    if (action === 'lock_card_and_open_case') {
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
    if (action === 'set_travel_notice') {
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
    if (action === 'request_specialist_handoff') {
        values = { reason: str(args, 'reason'), summary: str(args, 'summary', 500) };
        summary = `Record a simulated card-specialist handoff: ${values.reason}. No real callback is scheduled.`;
    }
    const current = s.pendingReview;
    const same = current?.kind === action && JSON.stringify(current.args) === JSON.stringify(values);
    // A lock can expand to a lock and case. A late lock or handoff cannot narrow that review.
    const upgrade = current?.kind === 'lock_card' && action === 'lock_card_and_open_case';
    if (current && current.kind !== action && !upgrade) {
        return {
            ...result('review_pending', 'Keep the current review. ' + current.summary + ' Clarify any change with the caller before replacing it.'),
            reviewStatus: 'pending', actionKind: current.kind,
        };
    }
    if (!same) {
        // The answer and its review commit together under one revision, including on a Redis retry.
        if (s.revision === revisionBeforeAction) changed();
        s.pendingReview = { id: randomUUID(), kind: action as BankActionKind, args: values, summary, revision: s.revision, expiresAt: Date.now() + 5 * 60000 };
    }
    return {
        ...result('confirmation_required', summary + ' Wait for a subsequent explicit confirmation before calling confirm_bank_action.'),
        reviewStatus: 'pending', actionKind: s.pendingReview!.kind,
    };
}
