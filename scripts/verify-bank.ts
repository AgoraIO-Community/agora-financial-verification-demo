import { closeBankStorage } from '../lib/bank-storage';
import assert from 'node:assert/strict';
import { createBankSession, executeBankTool, revokeBankSession, bindBankSession, setBankAgent, BankError, readBankSnapshot, markBankStopped, markBankStartUncertain, allocateBankIdentity } from '../lib/bank-store';
import { BANK_FIXTURES } from '../lib/scenario-knowledge';
import { getScenarioTools } from '../lib/agent-tools';
import { NextRequest } from 'next/server';
import { GET as state } from '../app/api/bank/state/route';
import { POST as action } from '../app/api/bank/actions/route';
import { POST as voice } from '../app/api/bank/tools/route';
import { GET as getToken } from '../app/api/generate-agora-token/route';
import { POST as stop } from '../app/api/stop-conversation/route';
const DEMO_CUSTOMER = BANK_FIXTURES[0].customer;
const verified = async () => { const { sessionToken: t } = await createBankSession('support', 0); await executeBankTool(t, 'verifyDemoCustomer', DEMO_CUSTOMER); return t; };
const fail = (fn: () => Promise<unknown>, code: string) => assert.rejects(fn, (e: unknown) => e instanceof BankError && e.code === code);
async function verifyMixedInputSession() {
    const { sessionToken: token, snapshot } = await createBankSession('support', 1);
    const identity = await allocateBankIdentity(token, 'mixed-input');
    const capability = await bindBankSession(token, identity.channel, identity.uid);
    await setBankAgent(token, 'mixed-agent');
    const call = async (tool: string, args = {}) => voice(new NextRequest('http://localhost/api/bank/tools', {
        method: 'POST', headers: { Authorization: 'Bearer ' + capability }, body: JSON.stringify({ tool, ...args }),
    }));
    const originalFetch = globalThis.fetch;
    const updates: { path: string; method: string; instructions: string; carried: unknown[] }[] = [];
    globalThis.fetch = async (url, init) => {
        const path = new URL(url instanceof Request ? url.url : String(url)).pathname;
        if ((init?.method ?? 'GET') === 'GET' && path.endsWith('/history'))
            return Response.json({ agent_session_id: 'mixed-agent', status: 'running', items: [{ role: 'user', content: 'Earlier caller turn' }] });
        const { agent } = JSON.parse(String(init?.body));
        const [system, ...carried] = agent.overrides.messages;
        updates.push({ path, method: String(init?.method), instructions: system.content, carried });
        return Response.json({ agent_session_id: 'mixed-agent', status: 'running', create_ts: 1, stop_ts: null, failure: null });
    };
    try {
        assert.equal((await call('lockCard', { verificationStatus: 'verified' })).status, 403);
        assert.equal((await (await call('getSessionState')).json()).verificationStatus, 'unverified');
        const verified = await action(new NextRequest('http://localhost/api/bank/actions', {
            method: 'POST', headers: { 'x-demo-session': token },
            body: JSON.stringify({ tool: 'verifyDemoCustomer', args: snapshot.demoCustomer }),
        }));
        assert.equal((await verified.json()).code, 'verified');
        assert.equal(updates.length, 1);
        assert.match(updates[0].path, /\/sessions\/mixed-agent$/);
        assert.equal(updates[0].method, 'PATCH');
        assert.deepEqual(updates[0].carried, [{ role: 'user', content: 'Earlier caller turn' }], 'The v3 update must keep the call history');
        assert.match(updates[0].instructions, /server has verified/i);
        assert.ok(!updates[0].instructions.includes(snapshot.demoCustomer.name));
        const current = await (await call('getSessionState')).json();
        assert.equal(current.verificationStatus, 'verified');
        assert.equal(current.reviewStatus, 'none');
        assert.equal(current.snapshot.revision, 1);
        const trip = { destination: 'Porto', returnDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10) };
        const review = await (await call('setTravelNotice', trip)).json();
        assert.equal(review.snapshot.revision, 2);
        assert.equal(review.snapshot.travelNotice, null);
        const decision = { reviewId: review.snapshot.pendingReview.id, decision: 'confirm' };
        await executeBankTool(token, 'confirmBankAction', decision);
        const replay = await (await call('confirmBankAction', decision)).json();
        assert.deepEqual(replay.snapshot.travelNotice, trip);
        assert.equal(replay.snapshot.revision, 3);
        const saved = await (await call('getSessionState')).json();
        assert.equal(saved.verificationStatus, 'verified');
        assert.equal(saved.reviewStatus, 'completed');
        await call('verifyDemoCustomer', snapshot.demoCustomer);
        assert.equal(updates.length, 1);
    } finally {
        globalThis.fetch = originalFetch;
        await markBankStopped(token);
        await revokeBankSession(token);
    }
}

async function verifyVoiceUpdates() {
    const token = await verified();
    const identity = await allocateBankIdentity(token, 'updates');
    const toolToken = await bindBankSession(token, identity.channel, identity.uid);
    const subscribe = (browserToken: string) => state(new NextRequest('http://localhost/api/bank/state', {
        headers: { 'x-demo-session': browserToken, accept: 'text/event-stream' },
    }));
    assert.equal((await subscribe(toolToken)).status, 401);
    const stream = await subscribe(token);
    assert.equal(stream.headers.get('content-type'), 'text/event-stream');
    const reader = stream.body!.getReader();
    const timeout = setTimeout(() => void reader.cancel(), 6000);
    try {
        assert.equal((await reader.read()).done, false);
        const response = await voice(new NextRequest('http://localhost/api/bank/tools', {
            method: 'POST', headers: { Authorization: 'Bearer ' + toolToken },
            body: JSON.stringify({ tool: 'getFlaggedTransaction' }),
        }));
        assert.equal(response.status, 200);
        assert.equal((await response.json()).uiNotified, true);
        const update = await reader.read();
        assert.equal(update.done, false);
        assert.equal(new TextDecoder().decode(update.value), 'data: changed\n\n');
        assert.equal((await readBankSnapshot(token)).selectedTransactionId, 'txn-flagged');
    } finally {
        clearTimeout(timeout);
        await reader.cancel();
        await markBankStopped(token);
        await revokeBankSession(token);
    }
}

async function verifyPurchaseReviews() {
    const { sessionToken, snapshot } = await createBankSession('fraud-alert', 1);
    const identity = await allocateBankIdentity(sessionToken, 'purchase-review');
    const capability = await bindBankSession(sessionToken, identity.channel, identity.uid);
    const call = (tool: string, args = {}) => executeBankTool(capability, tool, args, true);
    const feedback = { transactionId: 'txn-flagged', recognized: false };
    const both = { ...feedback, requestedAction: 'lock_and_open_case' };
    try {
        await fail(() => call('recordTransactionResponse', both), 'verification_required');
        await call('verifyDemoCustomer', snapshot.demoCustomer);
        await fail(() => call('recordTransactionResponse', both), 'transaction_required');
        const original = await call('getFlaggedTransaction');
        await fail(() => call('recordTransactionResponse', { ...both, recognized: true }), 'invalid_input');
        await fail(() => call('recordTransactionResponse', { ...feedback, requestedAction: 'other' }), 'invalid_input');
        assert.deepEqual(await readBankSnapshot(sessionToken), original.snapshot);
        const prepared = await call('recordTransactionResponse', both);
        const review = prepared.snapshot.pendingReview!;
        assert.equal(review?.kind, 'lock_card_and_open_case');
        assert.equal(review.args.transactionId, feedback.transactionId);
        assert.equal(prepared.snapshot.revision, original.snapshot.revision + 1);
        assert.equal(prepared.snapshot.transactions.find(t => t.id === feedback.transactionId)?.response, 'unrecognized');
        assert.equal(prepared.snapshot.card?.status, 'active');
        assert.equal(prepared.snapshot.case, null);

        // A duplicate answer, standalone lock or unrelated handoff must not replace the combined review.
        for (const duplicate of [
            await call('recordTransactionResponse', both),
            await call('recordTransactionResponse', feedback),
            await call('lockCard'),
            await call('requestSpecialistHandoff', { reason: 'Card assistance', summary: 'Question' }),
        ]) {
            assert.deepEqual(duplicate.snapshot.pendingReview, review);
            assert.equal(duplicate.snapshot.revision, review.revision);
        }
        await call('confirmBankAction', { reviewId: review.id, decision: 'decline' });
        const recorded = await call('recordTransactionResponse', { ...feedback, requestedAction: 'record_only' });
        assert.equal(recorded.snapshot.pendingReview, null);
        assert.equal(recorded.snapshot.card?.status, 'active');
        assert.equal(recorded.snapshot.case, null);
        const only = await call('recordTransactionResponse', { ...feedback, requestedAction: 'lockCard' });
        assert.equal(only.snapshot.pendingReview?.kind, 'lockCard');
        const upgraded = await call('lock_card_and_open_case', { transactionId: feedback.transactionId });
        assert.equal(upgraded.snapshot.pendingReview?.kind, 'lock_card_and_open_case');
        const stale = { reviewId: only.snapshot.pendingReview!.id, decision: 'confirm' };
        await fail(() => call('confirmBankAction', stale), 'review_expired');
        const current = { reviewId: upgraded.snapshot.pendingReview!.id, decision: 'confirm' };
        const done = await call('confirmBankAction', current);
        assert.equal(done.snapshot.card?.status, 'locked');
        assert.equal(done.snapshot.case?.transactionId, feedback.transactionId);
        assert.deepEqual((await call('confirmBankAction', current)).snapshot, done.snapshot);
        assert.deepEqual((await call('recordTransactionResponse', both)).snapshot, done.snapshot);
    } finally {
        await markBankStopped(sessionToken);
        await revokeBankSession(sessionToken);
    }
}

async function verifySharedStorage(url: string) {
    process.env.REDIS_URL = url;
    try {
        await verifyPurchaseReviews();
        await verifyVoiceUpdates();
        const token = await verified();
        const identity = await allocateBankIdentity(token, 'shared-channel');
        const tool = await bindBankSession(token, identity.channel, identity.uid);
        await setBankAgent(token, 'test-agent');
        await executeBankTool(tool, 'getFlaggedTransaction', {}, true);
        const transactionId = 'txn-flagged';
        await executeBankTool(token, 'recordTransactionResponse', { transactionId, recognized: false });
        await Promise.all([
            executeBankTool(tool, 'lock_card_and_open_case', { transactionId }, true),
            executeBankTool(token, 'lockCard', {}),
        ]);
        const prepared = await readBankSnapshot(token);
        assert.equal(prepared.pendingReview?.kind, 'lock_card_and_open_case');
        const decision = { reviewId: prepared.pendingReview!.id, decision: 'confirm' };
        closeBankStorage();
        const [click, callback] = await Promise.all([
            executeBankTool(token, 'confirmBankAction', decision),
            executeBankTool(tool, 'confirmBankAction', decision, true),
        ]);
        assert.ok(click.snapshot.case?.reference);
        assert.deepEqual(click.snapshot, callback.snapshot);
        assert.equal(click.snapshot.revision, prepared.revision + 1);
        await markBankStopped(token);
        await fail(() => executeBankTool(tool, 'getSessionState', {}, true), 'session_expired');
        await revokeBankSession(token);
        await fail(() => readBankSnapshot(token), 'session_expired');
        console.log('Redis reconnect, concurrent voice/click confirmation and revocation passed.');
    } finally {
        closeBankStorage();
        delete process.env.REDIS_URL;
    }
}

async function main() {
    delete process.env.REDIS_URL;
    delete process.env.VERCEL;
    delete process.env.AGORA_CUSTOMER_ID;
    delete process.env.AGORA_CUSTOMER_SECRET;
    process.env.NEXT_PUBLIC_AGORA_APP_ID = '0123456789abcdef0123456789abcdef';
    process.env.NEXT_AGORA_APP_CERTIFICATE = 'fedcba9876543210fedcba9876543210';
    assert.equal((await getToken(new NextRequest('http://localhost/api/generate-agora-token'))).status, 401);
    const ownerA = (await createBankSession('support')).sessionToken;
    const ownerB = (await createBankSession('support')).sessionToken;
    const mint = async (token: string, query = '') => getToken(new NextRequest('http://localhost/api/generate-agora-token' + query, {headers: {'x-demo-session': token}}));
    const allocatedA = await (await mint(ownerA)).json();
    assert.equal((await mint(ownerB, '?uid=bank-server&channel=' + allocatedA.channel)).status, 400);
    const allocatedB = await (await mint(ownerB)).json();
    assert.notEqual(allocatedA.channel, allocatedB.channel);
    assert.match(allocatedB.uid, /^[1-9][0-9]*$/);
    assert.equal((await mint(ownerA, '?uid=' + allocatedB.uid + '&channel=' + allocatedB.channel)).status, 400);
    const renewal = await mint(ownerA); assert.equal(renewal.headers.get('cache-control'), 'no-store');
    const renewed = await renewal.json();
    assert.match(renewed.channel, /[a-f0-9]{32}$/); assert.ok(Buffer.byteLength(renewed.channel) <= 64);
    assert.equal(renewed.uid, allocatedA.uid); assert.equal(renewed.channel, allocatedA.channel);
    await fail(() => bindBankSession(ownerA, allocatedB.channel, allocatedB.uid), 'session_bound');
    await revokeBankSession(ownerA); assert.equal((await mint(ownerA)).status, 401);

    const cycle = [];
    for (let i = 0; i < BANK_FIXTURES.length; i++) cycle.push((await createBankSession('support')).snapshot.demoCustomer.cardLastFour);
    assert.equal(new Set(cycle).size, BANK_FIXTURES.length);
    const mixed = await createBankSession('support', 1);
    assert.equal((await executeBankTool(mixed.sessionToken, 'verifyDemoCustomer', BANK_FIXTURES[0].customer)).code, 'verification_failed');
    for (let i = 0; i < BANK_FIXTURES.length; i++) {
        const fixtureSession = await createBankSession('support', i);
        assert.equal(fixtureSession.snapshot.demoCustomer.name, BANK_FIXTURES[i].customer.name);
        assert.equal(fixtureSession.snapshot.transactions.length, 0);
        assert.equal((await executeBankTool(fixtureSession.sessionToken, 'verifyDemoCustomer', BANK_FIXTURES[i].customer)).code, 'verified');
        const tx = (await executeBankTool(fixtureSession.sessionToken, 'getRecentTransactions', {})).snapshot.transactions;
        assert.equal(tx.length, 7);
        assert.equal(tx[0].merchant, BANK_FIXTURES[i].merchant);
        assert.deepEqual((await executeBankTool(fixtureSession.sessionToken, 'getRecentTransactions', {})).snapshot.transactions, tx);
        assert.match((await executeBankTool(fixtureSession.sessionToken, 'lockCard', {})).message, new RegExp(BANK_FIXTURES[i].customer.cardLastFour));
    }
    const fresh = await createBankSession('support', 0);
    assert.equal(fresh.snapshot.card, null);
    assert.deepEqual(fresh.snapshot.transactions, []);
    await fail(() => executeBankTool(fresh.sessionToken, 'getRecentTransactions', {}), 'verification_required');
    for (let n = 0; n < 3; n++)
        await executeBankTool(fresh.sessionToken, 'verifyDemoCustomer', { ...DEMO_CUSTOMER, cardLastFour: '0000' });
    assert.equal((await executeBankTool(fresh.sessionToken, 'verifyDemoCustomer', DEMO_CUSTOMER)).code, 'locked_out');
    const viewSession = await verified();
    const flaggedView = (await executeBankTool(viewSession, 'getFlaggedTransaction', {})).snapshot;
    const listView = (await executeBankTool(viewSession, 'getRecentTransactions', {})).snapshot;
    assert.equal(listView.selectedTransactionId, null); assert.ok(listView.revision > flaggedView.revision);
    const t = await verified();
    await executeBankTool(t, 'getRecentTransactions', {});
    await fail(() => executeBankTool(t, 'recordTransactionResponse', { transactionId: 'txn-flagged', recognized: 'false' }), 'invalid_input');
    await executeBankTool(t, 'recordTransactionResponse', { transactionId: 'txn-flagged', recognized: false });
    const prep = await executeBankTool(t, 'lock_card_and_open_case', { transactionId: 'txn-flagged' });
    assert.equal(prep.snapshot.card?.status, 'active');
    assert.equal(prep.snapshot.case, null);
    const reviewId = prep.snapshot.pendingReview!.id;
    const other = await verified();
    await fail(() => executeBankTool(other, 'confirmBankAction', { reviewId, decision: 'confirm' }), 'review_expired');
    const [result, duplicate] = await Promise.all([
        executeBankTool(t, 'confirmBankAction', { reviewId, decision: 'confirm' }),
        executeBankTool(t, 'confirmBankAction', { reviewId, decision: 'confirm' }),
    ]);
    assert.equal(result.snapshot.case?.reference, duplicate.snapshot.case?.reference);
    assert.equal(result.snapshot.card?.status, 'locked');
    assert.ok(result.snapshot.case?.reference);
    const replay = await executeBankTool(t, 'confirmBankAction', { reviewId, decision: 'confirm' });
    assert.equal(replay.snapshot.case?.reference, result.snapshot.case?.reference);
    await fail(() => executeBankTool(t, 'confirmBankAction', { reviewId, decision: 'decline' }), 'decision_conflict');
    await executeBankTool(t, 'recordTransactionResponse', { transactionId: 'txn-flagged', recognized: true });
    assert.equal((await readBankSnapshot(t)).card?.status, 'locked');
    assert.ok((await readBankSnapshot(t)).case);
    await fail(() => executeBankTool(t, 'setTravelNotice', { destination: 'Paris', returnDate: '2099-01-01' }), 'card_locked');
    const stale = (await executeBankTool(other, 'lockCard', {})).snapshot.pendingReview!;
    await executeBankTool(other, 'getRecentTransactions', {});
    await fail(() => executeBankTool(other, 'confirmBankAction', { reviewId: stale.id, decision: 'confirm' }), 'review_expired');
    assert.equal((await readBankSnapshot(other)).pendingReview, null);
    const expiring = (await executeBankTool(other, 'lockCard', {})).snapshot.pendingReview!;
    const clock = Date.now;
    try {
        Date.now = () => expiring.expiresAt + 1;
        await fail(() => executeBankTool(other, 'confirmBankAction', { reviewId: expiring.id, decision: 'confirm' }), 'review_expired');
        assert.equal((await readBankSnapshot(other)).pendingReview, null);
        assert.equal((await executeBankTool(other, 'lockCard', {})).code, 'confirmation_required');
    } finally {
        Date.now = clock;
    }
    const travel = await verified();
    await fail(() => executeBankTool(travel, 'setTravelNotice', { destination: 'Paris', returnDate: '2026-02-30' }), 'invalid_date');
    const returnDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const tr = (await executeBankTool(travel, 'setTravelNotice', { destination: 'Paris', returnDate })).snapshot.pendingReview!;
    const travelIdentity = await allocateBankIdentity(travel, 'travel');
    const agentToken = await bindBankSession(travel, travelIdentity.channel, travelIdentity.uid);
    const reread = () => executeBankTool(agentToken, 'getSessionState', {}, true);
    assert.equal((await reread()).reviewStatus, 'pending');
    await executeBankTool(travel, 'confirmBankAction', { reviewId: tr.id, decision: 'confirm' });
    const saved = await reread();
    assert.equal(saved.reviewStatus, 'completed');
    assert.equal(saved.actionKind, 'setTravelNotice');
    assert.match(saved.message, /travel notice is saved/i);
    assert.equal(saved.snapshot.pendingReview, null);
    const updated = await executeBankTool(travel, 'setTravelNotice', { destination: 'Berlin', returnDate });
    assert.equal((await reread()).reviewStatus, 'pending');
    await executeBankTool(travel, 'confirmBankAction', { reviewId: updated.snapshot.pendingReview!.id, decision: 'decline' });
    assert.equal((await reread()).reviewStatus, 'declined');
    assert.equal((await readBankSnapshot(travel)).travelNotice?.destination, 'Paris');
    const handoff = (await executeBankTool(travel, 'requestSpecialistHandoff', { reason: 'Question', summary: 'Sample card question' })).snapshot.pendingReview!;
    await executeBankTool(travel, 'confirmBankAction', { reviewId: handoff.id, decision: 'confirm' });
    assert.ok((await readBankSnapshot(travel)).handoff?.reference);
    assert.equal((await reread()).actionKind, 'requestSpecialistHandoff');
    await executeBankTool(travel, 'getRecentTransactions', {});
    assert.equal((await reread()).reviewStatus, 'none');
    const revoked = await verified();
    const revokedIdentity = await allocateBankIdentity(revoked, 'test-channel');
    const voiceToken = await bindBankSession(revoked, revokedIdentity.channel, revokedIdentity.uid);
    await fail(() => revokeBankSession(revoked), 'call_active');
    await markBankStopped(revoked);
    await revokeBankSession(revoked);
    await fail(() => executeBankTool(voiceToken, 'getSessionState', {}, true), 'session_expired');
    const expired = await verified();
    const now = Date.now;
    Date.now = () => now() + 31 * 60000;
    try {
        await fail(() => readBankSnapshot(expired), 'session_expired');
    } finally {
        Date.now = now;
    }
    const active = await verified();
    await setBankAgent(active, 'owned-agent');
    await fail(() => revokeBankSession(active), 'call_active');
    await markBankStopped(active);
    await revokeBankSession(active);
    const uncertain = await verified();
    const uncertainIdentity = await allocateBankIdentity(uncertain, 'uncertain');
    await bindBankSession(uncertain, uncertainIdentity.channel, uncertainIdentity.uid);
    await markBankStartUncertain(uncertain);
    await fail(() => bindBankSession(uncertain, uncertainIdentity.channel, uncertainIdentity.uid), 'call_started');
    await fail(() => revokeBankSession(uncertain), 'call_active');
    const routeToken = await verified();
    const routeIdentity = await allocateBankIdentity(routeToken, 'test-channel');
    const v = await bindBankSession(routeToken, routeIdentity.channel, routeIdentity.uid);
    const unauthorized = await voice(new NextRequest('http://localhost/api/bank/tools', { method: 'POST', headers: { Authorization: 'Bearer ' + routeToken }, body: JSON.stringify({ tool: 'getSessionState' }) }));
    assert.equal(unauthorized.status, 401);
    const good = await voice(new NextRequest('http://localhost/api/bank/tools', { method: 'POST', headers: { Authorization: 'Bearer ' + v }, body: JSON.stringify({ tool: 'getSessionState' }) }));
    assert.equal(good.status, 200);
    const cross = await action(new NextRequest('http://localhost/api/bank/actions', { method: 'POST', headers: { Origin: 'https://evil.test', 'x-demo-session': routeToken }, body: JSON.stringify({ tool: 'getCardSummary', args: {} }) }));
    assert.equal(cross.status, 403);
    const wrongStop = await stop(new NextRequest('http://localhost/api/stop-conversation', { method: 'POST', body: JSON.stringify({ agent_id: 'foreign', bankSessionToken: routeToken }) }));
    assert.equal(wrongStop.status, 403);
    const defs = getScenarioTools('https://tools.example.test', v);
    await verifyPurchaseReviews();
    assert.equal(defs.some(d => d.function.name === 'lock_card_and_open_case'), false);
    const responseTool = defs.find(d => d.function.name === 'recordTransactionResponse');
    assert.equal(responseTool?.server?.body?.requestedAction, '{{args.requestedAction}}');
    assert.ok(defs.every(d => d.type === 'function' && d.server?.headers?.Authorization === 'Bearer ' + v));
    await verifyMixedInputSession();
    await verifyVoiceUpdates();
    if (process.env.BANK_TEST_REDIS_URL) await verifySharedStorage(process.env.BANK_TEST_REDIS_URL);
    console.log('Bank session isolation, verification/lockout, review/replay, travel, handoff, expiry and HTTP ownership checks passed.');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
