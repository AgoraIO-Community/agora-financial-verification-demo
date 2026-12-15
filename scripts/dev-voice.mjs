import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { parseEnv } from 'node:util';

const local = parseEnv(readFileSync('.env.local', 'utf8'));
const origin = (process.env.AGENT_TOOL_SERVER_URL ?? local.AGENT_TOOL_SERVER_URL)?.trim();
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
let tunnel;
let app;
let proxy;
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  proxy?.close();
  proxy?.closeAllConnections();
  tunnel?.kill();
  app?.kill();
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

// Keep the Next.js dev server and browser session endpoints off the tunnel.
async function forwardTool(req, res) {
  const auth = req.headers.authorization;
  if (req.method !== 'POST' || req.url !== '/api/bank/tools' || !auth?.startsWith('Bearer ')) {
    res.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const response = await fetch(`http://127.0.0.1:${port}/api/bank/tools`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { authorization: auth, 'content-type': 'application/json' },
      body: Buffer.concat(chunks),
    });
    res.writeHead(response.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(await response.text());
  } catch {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  }
}

async function startTunnel() {
  proxy = createServer(forwardTool);
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  const target = 'http://127.0.0.1:' + proxy.address().port;
  console.log('Opening a temporary Cloudflare tunnel for POST /api/bank/tools.');
  tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', target], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const lines = createInterface({ input: tunnel.stderr });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Tunnel timeout. Check cloudflared or configure AGENT_TOOL_SERVER_URL.')), 30000);
    tunnel.once('error', () => {
      clearTimeout(timer);
      reject(new Error('Install cloudflared or set AGENT_TOOL_SERVER_URL to your own HTTPS origin.'));
    });
    tunnel.once('exit', () => {
      clearTimeout(timer);
      if (stopping) return;
      if (app) {
        console.error('The tool tunnel stopped. Restart pnpm dev:voice.');
        stop(1);
      } else {
        reject(new Error('Could not open the tool tunnel. Check cloudflared or set AGENT_TOOL_SERVER_URL.'));
      }
    });
    lines.on('line', line => {
      const url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0];
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });
  });
}

try {
  const toolOrigin = origin || await startTunnel();
  if (!stopping) {
    app = spawn(process.execPath, [next, 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
      env: { ...process.env, AGENT_TOOL_SERVER_URL: toolOrigin }, stdio: 'inherit',
    });
    app.once('exit', code => stop(code ?? 1));
    app.once('error', () => stop(1));
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
