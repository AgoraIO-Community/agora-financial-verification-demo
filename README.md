# Agora Bank Card Support Assistant

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

> **Conversational AI v3:** this branch uses the Agora Conversational AI v3 API through `agora-agents` 3. The previous v2 Engine version stays on the [`v2` branch](https://github.com/AgoraIO-Community/agora-financial-verification-demo/tree/v2).

A voice-driven fictional banking workspace built with Agora, Next.js and server-side tools. The screen changes with the task: verification, transaction details, action review, then a card status or case receipt. The agent receives tool results and the browser displays the latest server state.

## What you can try

- **Card support:** verify a fictional profile, review unfamiliar charges, lock a lost card, save a travel notice or record a specialist handoff.
- **Fraud alert:** let the agent lead a browser conversation about a flagged purchase, then recognize it or confirm a simulated freeze and case.
- **Voice or clicks:** inspect transactions and review actions on screen while speaking. A compact visualizer and speaker-labeled captions keep the current turn visible.
- **Failure paths:** failed verification, three-attempt lockout, declined or expired reviews, repeated confirmations and session reset.

All records and banking actions are fictional. No real card, bank, dispute, money transfer or specialist is involved. Fraud alert is a browser scenario; this version does not dial phones.

## Run locally

Use Node.js 24, pnpm 9.15.9 and an Agora project with Conversational AI and RTM enabled. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) once (`brew install cloudflared` on macOS) for local tool callbacks.

```bash
pnpm install --frozen-lockfile
cp env.local.example .env.local
```

The first local install records its start time in `.agora-demo-install-time`. pnpm writes it before dependency resolution. With `npm install`, the install script reads the npm process start time when available. Reinstalling preserves the original value.

Fill in `NEXT_PUBLIC_AGORA_APP_ID` and `NEXT_AGORA_APP_CERTIFICATE` in `.env.local`. Keep the certificate and all other secrets server-side.

```bash
pnpm run doctor
pnpm dev:voice
```

Open the local URL printed by Next.js. The command starts a temporary Cloudflare Quick Tunnel that forwards authenticated `POST /api/bank/tools` requests to the local server. Stop it with Ctrl+C. With your own public HTTPS origin, set `AGENT_TOOL_SERVER_URL` without a path or query and run `pnpm dev` directly.

After a voice tool runs, a session-scoped event stream prompts the browser to fetch the latest snapshot. For direct RTM snapshot delivery, set both `AGORA_CUSTOMER_ID` and `AGORA_CUSTOMER_SECRET` to your Agora REST credentials. Reconnects and voice turn transitions also refresh state.

## Try the demo

Choose card support or fraud alert. Use only the fictional profile shown on screen for the current session. A fresh session selects a different sample customer/card and transaction history; the selected data stays consistent throughout the call. Ask about an unfamiliar charge and follow the verification steps. Identify a transaction, review the proposed action and confirm or decline it. Try a lost card or travel notice in a fresh session.

The published profile is a test fixture, not secure customer authentication. Do not enter real identity details, full card numbers, PINs or banking passwords. Voice confirmation demonstrates an agent workflow; real financial actions need an appropriate authorization mechanism.

## How it works

1. Next.js creates a scoped, expiring demo session and starts the Agora voice agent with HTTP tool contracts.
2. Tools read or update server-owned fictional bank state after verification and business-rule checks.
3. Proposed mutations create a review. A later confirmation executes the exact current review with duplicate-request protection.
4. The structured result returns to the model. The browser updates the banking views through a server event or RTM push.
5. Clicks use the same business service and notify the agent to read current state. Transcript text never triggers account mutations.

See [architecture](ARCHITECTURE.md), the [eight-step recipe](RECIPE.md), the [build plan](docs/CARD-SUPPORT-BUILD-PLAN.md) and [validation/open decisions](docs/IMPLEMENTATION-REVIEW.md).

## Preview

![Bank transaction detail](.github/images/financial-desktop-detail.png)

[Action confirmation](.github/images/financial-desktop-confirmation.png) · [Completed case](.github/images/financial-desktop-outcome.png) · [Mobile session layout](.github/images/financial-mobile-ended.png)

## Storage and hosting

Local sessions use process memory and reset on restart. For Vercel or multiple instances, set server-side `REDIS_URL` to a shared Redis 6.2+ primary (use `rediss://` for TLS). Session records expire after 30 minutes. All instances serving the same deployment must use the same store.

On Vercel, enable system environment variables. Production defaults to the project's production domain (`VERCEL_PROJECT_PRODUCTION_URL`). Set `AGENT_TOOL_SERVER_URL` to override it or to use a publicly reachable preview. Agora must be able to POST to the tool endpoint without a Vercel sign-in.

## Verify and extend

```bash
pnpm run verify
```

Offline verification checks code and simulated behavior. A production build does not prove voice or RTM delivery. Separately test voice → tool → result → response → UI, along with click/voice agreement, session isolation and reconnection.

- Agent instructions: [lib/agent-config.ts](lib/agent-config.ts)
- HTTP tool contracts: [lib/agent-tools.ts](lib/agent-tools.ts)
- Mock bank and authorization: [lib/bank-store.ts](lib/bank-store.ts)
- Shared UI state: [lib/bank-types.ts](lib/bank-types.ts)
- Scenario copy: [lib/presentation.ts](lib/presentation.ts)

Replace the mock bank behind its tool contracts when integrating a real service. Preserve confirmation, idempotency, scoped access and honest results. Keep provider secrets out of prompts and browser bundles.

[Agora Recipes](https://recipes.agora.io/topics/popular-use-cases) · [Agora Console](https://console.agora.io/) · [License](LICENSE)
