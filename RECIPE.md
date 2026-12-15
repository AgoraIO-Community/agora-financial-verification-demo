# Bank Card Support Assistant

## 1. What you build

An Agora voice assistant embedded in a dynamic fictional banking screen. Customers can review a transaction, lock a lost card, save a travel notice or request specialist help. A second browser scenario starts a fraud-alert conversation. Server tools update mock bank records, return structured results to the model and notify the browser when state changes.

## 2. Prerequisites

Use Node.js 24, pnpm 9.15.9 and an Agora project with Conversational AI and RTM enabled. Install cloudflared for temporary local callbacks or provide a public HTTPS origin.

## 3. Configure the app

Copy `env.local.example` to `.env.local`. Set `NEXT_PUBLIC_AGORA_APP_ID` and `NEXT_AGORA_APP_CERTIFICATE`. The browser uses a session event stream by default. The optional REST credential pair enables direct RTM pushes. The UI also fetches state at agent turn boundaries.

## 4. Run the app

Run `pnpm install --frozen-lockfile`, `pnpm run doctor`, then `pnpm dev:voice`. This starts a temporary Cloudflare tunnel for the tool route. To use an existing HTTPS origin set `AGENT_TOOL_SERVER_URL` and run `pnpm dev`. Open the local page, allow microphone access and select a scenario.

## 5. Try a conversation

Use the fictional name, birth date and card suffix shown for the current session. Each session selects a sample profile and a coherent transaction history from a varied catalog; those records remain stable during the call. Ask about an unfamiliar charge. After verification, select a purchase by voice or on screen, say whether you recognize it, and review the proposed card lock/case. Confirm or decline explicitly. Try a lost-card request or travel notice in a fresh session. Three failed verification attempts lock the current session. Do not use real identity or card details.

## 6. Understand the boundary

The banking data and actions are simulated, but tools and state transitions execute on the server. No real card is frozen, dispute submitted, staff member contacted or money moved. The fraud-alert scenario is a browser conversation, not an outbound phone call. Verification against public fixtures is not production authentication. A model reporting verbal confirmation is not independent proof of financial authorization.

Local state lives in memory. Set `REDIS_URL` for Vercel or other multi-instance deployments to share expiring sessions and enforce atomic confirmations. See [hosting](README.md#storage-and-hosting).

## 7. Customize the scenario

Edit [agent instructions](lib/agent-config.ts), [tool definitions](lib/agent-tools.ts), [bank state](lib/bank-store.ts) and [presentation](lib/presentation.ts). Replace the mock bank behind these contracts with your own authenticated service. Keep server authorization, explicit confirmations, idempotent mutations and structured results. See the [build plan](docs/CARD-SUPPORT-BUILD-PLAN.md) and [architecture](ARCHITECTURE.md).

## 8. Verify

Run `pnpm run verify`. Offline tests and a production build do not establish live voice success. Separately test voice → tool → structured result → agent response → RTM UI updates, plus click/voice agreement, retry behavior and session isolation. Record which checks actually ran.
