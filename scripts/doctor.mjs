import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();
const envPath = path.join(projectRoot, '.env.local');
const envExamplePath = path.join(projectRoot, 'env.local.example');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const majorVersion = Number.parseInt(process.versions.node.split('.')[0], 10);
if (Number.isNaN(majorVersion) || majorVersion !== 24) {
  fail(`Node.js 24 is required. Current version: ${process.versions.node}`);
}

if (!process.env.npm_config_user_agent?.includes('pnpm')) {
  fail('Run this repo with pnpm so installs and scripts stay consistent.');
}

if (!fs.existsSync(envExamplePath)) {
  fail('Missing env.local.example. Restore the tracked template before continuing.');
}

if (!fs.existsSync(envPath)) {
  fail('Missing .env.local. Copy env.local.example to .env.local before running the app.');
}

const envContents = fs.readFileSync(envPath, 'utf8');
const configured = Object.fromEntries(envContents.split(/\r?\n/).flatMap((line) => {
  const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
  return match ? [[match[1], match[2].replace(/^(['"])(.*)\1$/, '$2')]] : [];
}));
const setting = (key) => (process.env[key] ?? configured[key] ?? '').trim();
for (const key of ['NEXT_PUBLIC_AGORA_APP_ID', 'NEXT_AGORA_APP_CERTIFICATE']) {
  if (!setting(key)) {
    fail(`.env.local is missing a value for ${key}`);
  }
}

if (Boolean(setting('AGORA_CUSTOMER_ID')) !== Boolean(setting('AGORA_CUSTOMER_SECRET'))) {
  fail('Provide both optional REST credentials or leave both blank.');
}
const redis = setting('REDIS_URL');
if (redis && !['redis:', 'rediss:'].includes(URL.parse(redis)?.protocol)) {
  fail('Set REDIS_URL to a redis:// or rediss:// connection URL.');
}
if (setting('VERCEL') === '1' && !redis) fail('Set REDIS_URL in the Vercel project.');
const toolOrigin = setting('AGENT_TOOL_SERVER_URL');
if (toolOrigin) {
  const url = URL.parse(toolOrigin);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/') {
    fail('AGENT_TOOL_SERVER_URL must be a public HTTPS origin without a path, query or credentials.');
  }
}
console.log('Session storage: ' + (redis ? 'Redis' : 'single-process memory'));
if (!toolOrigin) console.log('For local voice, install cloudflared and run pnpm dev:voice to expose the tool endpoint.');
