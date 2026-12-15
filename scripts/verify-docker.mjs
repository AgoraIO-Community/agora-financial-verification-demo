import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const name = 'financial-verification-smoke-' + randomUUID().slice(0, 8);
const image = process.env.DOCKER_IMAGE || 'agoraio-community/agora-financial-verification-demo:local';
const appId = '0123456789abcdef0123456789abcdef';
const certificate = 'fedcba9876543210fedcba9876543210';

function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'docker failed');
  return result.stdout?.trim();
}

// This optional mode runs the identical HTTP checks against a locally launched
// standalone build when Docker is unavailable. It does not validate the image.
function standaloneOrigin() {
  if (process.argv.length === 2) return null;
  assert.equal(process.argv[2], '--origin', 'Usage: node scripts/verify-docker.mjs [--origin http://127.0.0.1:PORT]');
  assert.equal(process.argv.length, 4, 'Provide exactly one local standalone origin.');
  const url = new URL(process.argv[3]);
  assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)
    && url.port && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash,
  'Standalone smoke origin must be an HTTP loopback origin with an explicit port.');
  return url.origin;
}

async function verifyHttp(origin, headers = {}) {
  let ready = false;
  for (let attempt = 0; attempt < (process.argv[2] === '--deployment' ? 1 : 60); attempt++) {
    try {
      const response = await fetch(origin, { headers, redirect: 'error', signal: AbortSignal.timeout(5000) });
      await response.body?.cancel();
      if (response.ok) { ready = true; break; }
    } catch { /* Retry only while the local server starts. */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, 'Server did not serve the home page.');

  async function request(path, { method = 'GET', token, body, status = 200 } = {}) {
    const response = await fetch(origin + path, {
      method,
      redirect: 'error',
      headers: { ...headers, 'Content-Type': 'application/json', ...(token ? { 'x-demo-session': token } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, status, `${method} ${path}: expected HTTP ${status}, got ${response.status}`);
    assert.equal(response.headers.get('cache-control'), 'no-store', `${path} must not cache session data or credentials`);
    return response.json();
  }

  const unauthorized = await request('/api/generate-agora-token', { status: 401 });
  assert.equal(unauthorized.code, 'session_expired');
  const sessions = [];
  try {
    for (const scenario of ['support', 'fraud-alert']) {
      const session = await request('/api/bank/session', { method: 'POST', body: { scenario } });
      assert.equal(typeof session.sessionToken, 'string');
      assert.ok(session.sessionToken.length > 20, 'Session capability must be nonempty.');
      assert.equal(session.snapshot.scenario, scenario);
      sessions.push(session.sessionToken);
    }
    const first = await request('/api/generate-agora-token', { token: sessions[0] });
    const second = await request('/api/generate-agora-token', { token: sessions[1] });
    for (const credentials of [first, second]) {
      assert.equal(typeof credentials.token, 'string');
      assert.ok(credentials.token.length > 20, 'Expected a generated Agora token.');
      assert.match(credentials.uid, /^[1-9][0-9]*$/);
      assert.match(credentials.channel, /[a-f0-9]{32}$/);
      assert.ok(Buffer.byteLength(credentials.channel) <= 64, 'Channel exceeds the RTC limit.');
    }
    assert.notEqual(first.channel, second.channel, 'Independent sessions must receive different channels.');

    const override = await request('/api/generate-agora-token?uid=' + second.uid + '&channel=' + encodeURIComponent(second.channel), { token: sessions[0], status: 400 });
    assert.equal(override.code, 'identity_override');
    const renewed = await request('/api/generate-agora-token', { token: sessions[0] });
    assert.equal(renewed.uid, first.uid, 'Renewal must retain the owner session UID.');
    assert.equal(renewed.channel, first.channel, 'Renewal must retain the owner session channel.');
    assert.ok(renewed.token.length > 20);

    const removed = sessions[0];
    await request('/api/bank/session', { method: 'DELETE', token: removed });
    sessions.shift();
    const revoked = await request('/api/generate-agora-token', { token: removed, status: 401 });
    assert.equal(revoked.code, 'session_expired');
    const unaffected = await request('/api/generate-agora-token', { token: sessions[0] });
    assert.equal(unaffected.channel, second.channel, 'Resetting one session must not revoke another.');
  } finally {
    for (const token of sessions) await request('/api/bank/session', { method: 'DELETE', token });
  }
}

async function checkDeployment() {
  const [, , , base, mode, expectedOrigin] = process.argv;
  const url = new URL(base);
  assert.ok(['candidate', 'production'].includes(mode) && expectedOrigin);
  assert.ok(url.protocol === 'https:' && url.hostname.endsWith('.vercel.app') && !url.username && !url.password && !url.port);
  assert.equal(url.origin === expectedOrigin, mode === 'production', 'Unexpected deployment hostname');
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS;
  const headers = mode === 'candidate' && bypass ? { 'x-vercel-protection-bypass': bypass } : {};
  for (let attempt = 1; ; attempt++) {
    try {
      await verifyHttp(url.origin, headers);
      console.log(`Session and token checks passed for ${mode}`);
      return;
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise(resolve => setTimeout(resolve, 4000));
    }
  }
}

if (process.argv[2] === '--deployment') {
  await checkDeployment();
  process.exit(0);
}

let started = false;
try {
  let origin = standaloneOrigin();
  const standalone = Boolean(origin);
  if (!origin) {
    docker(['build', '--build-arg', 'NEXT_PUBLIC_AGORA_APP_ID=' + appId, '-t', image, '.'], { stdio: 'inherit' });
    docker(['run', '-d', '--name', name, '-p', '127.0.0.1::3000',
      '-e', 'NEXT_PUBLIC_AGORA_APP_ID=' + appId,
      '-e', 'NEXT_AGORA_APP_CERTIFICATE=' + certificate, image]);
    started = true;
    const port = docker(['port', name, '3000/tcp']).split(':').at(-1);
    origin = 'http://127.0.0.1:' + port;
  }
  await verifyHttp(origin);
  console.log(`${standalone ? 'Standalone HTTP' : 'Docker image and HTTP'} startup, session-owned tokens, no-store, renewal and revocation passed. No live Agora call was made.`);
} catch (error) {
  if (started) console.error(docker(['logs', name]));
  throw error;
} finally {
  if (started) docker(['rm', '-f', name]);
}
