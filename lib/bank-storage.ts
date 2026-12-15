import Redis from 'ioredis';
import { EventEmitter } from 'node:events';
import { randomInt } from 'node:crypto';

export class BankError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}

type Stored = { json: string; expiresAt: number };
const runtime = globalThis as typeof globalThis & {
    bankMemory?: Map<string, Stored>;
    bankFixtureIndex?: number;
    bankRedis?: Redis;
    bankChanges?: EventEmitter;
};
const memory = runtime.bankMemory ??= new Map<string, Stored>();

function redis() {
    const url = process.env.REDIS_URL?.trim();
    if (!url) {
        if (process.env.VERCEL === '1') {
            throw new BankError(503, 'storage_required', 'Configure REDIS_URL for shared sessions on Vercel.');
        }
        return null;
    }
    if (!runtime.bankRedis) {
        const client = new Redis(url, {
            connectTimeout: 3000, commandTimeout: 4000, maxRetriesPerRequest: 1,
            autoResendUnfulfilledCommands: false,
        });
        // Surface errors through the calling route without logging connection details.
        client.on('error', () => {});
        runtime.bankRedis = client;
    }
    return runtime.bankRedis;
}

export function closeBankStorage() {
    runtime.bankRedis?.disconnect();
    delete runtime.bankRedis;
}

const prefix = 'card-demo:v1:';

// Send only a change signal. The browser reads the latest snapshot with its
// session credential, including when a subscription is first established.
const changes = runtime.bankChanges ??= new EventEmitter();

export async function notifyBankChange(sessionId: string) {
    const client = redis();
    if (client) return (await client.publish(prefix + sessionId, 'changed')) > 0;
    return changes.emit(sessionId);
}

export async function subscribeBankChanges(sessionId: string, notify: () => void, onClose: () => void) {
    const client = redis();
    if (!client) {
        changes.on(sessionId, notify);
        return () => { changes.off(sessionId, notify); };
    }

    // A subscribed Redis connection cannot serve regular commands. Reconnect
    // via the HTTP stream so the browser also recovers missed revisions.
    const subscriber = client.duplicate({ retryStrategy: () => null });
    subscriber.on('error', onClose);
    subscriber.on('end', onClose);
    subscriber.on('message', notify);
    try {
        await subscriber.subscribe(prefix + sessionId);
    } catch (error) {
        subscriber.disconnect();
        throw error;
    }
    return () => subscriber.disconnect();
}

export async function nextFixture(count: number) {
    const client = redis();
    if (client) return (await client.incr(prefix + 'rotation')) % count;
    const index = runtime.bankFixtureIndex ?? randomInt(count);
    runtime.bankFixtureIndex = (index + 1) % count;
    return index;
}

export async function insertSession(key: string, json: string, expiresAt: number) {
    const client = redis();
    if (client) {
        await client.set(prefix + key, json, 'PXAT', expiresAt);
        return;
    }
    for (const [id, entry] of memory) {
        if (entry.expiresAt <= Date.now()) memory.delete(id);
    }
    if (memory.size >= 1000) throw new BankError(503, 'capacity', 'The demo is busy. Please try again shortly.');
    memory.set(key, { json, expiresAt });
}

export async function loadSession(key: string) {
    const client = redis();
    if (client) return client.get(prefix + key);
    const stored = memory.get(key);
    return stored && stored.expiresAt > Date.now() ? stored.json : null;
}

// Compare the complete record because lifecycle changes also matter and do not
// advance the UI revision. KEEPTTL prevents retries from extending a session.
const compareAndSet = `
    if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
    if ARGV[2] == '' then
        redis.call('DEL', KEYS[1])
    else
        redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
    end
    return 1
`;

export async function replaceSession(key: string, expected: string, next: string | null) {
    const client = redis();
    if (client) return (await client.eval(compareAndSet, 1, prefix + key, expected, next ?? '')) === 1;
    const current = memory.get(key);
    if (!current || current.json !== expected || current.expiresAt <= Date.now()) return false;
    if (next === null) memory.delete(key);
    else current.json = next;
    return true;
}
