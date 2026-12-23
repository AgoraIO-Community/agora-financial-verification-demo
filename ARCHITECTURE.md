# Bank Card Support architecture

The existing Agora RTC media and RTM transcript lifecycle remain in place. Next.js starts the managed agent with server-hosted function tools. The browser holds a session capability; the agent receives a separate tool capability. Neither capability is a real bank identity credential.

## State and tools

`lib/bank-store.ts` owns fictional bank state using [expiring session storage](lib/bank-storage.ts). `lib/bank-types.ts` defines the snapshot and review contracts. Every account operation checks verification and session scope. Unverified snapshots omit card and transaction details. Tool results carry the authoritative snapshot and revision.

`POST /api/bank/session` starts a demo session. `DELETE /api/bank/session` resets it. `GET /api/bank/state` supports initial/reconnect recovery. `POST /api/bank/actions` handles browser actions with `x-demo-session`; `POST /api/bank/tools` handles agent tools with a separate bearer capability. Read the handlers for exact validation and lifecycle behavior.

The voice agent calls `recordTransactionResponse` once with the retrieved purchase ID, the caller’s answer and `requestedAction`. A denial alone uses `record_only`, the default for existing clients. A caller can also request `lockCard` or `lock_and_open_case` for a denied purchase. The server records the answer and prepares the requested review in one transaction. The browser can still record the answer and request a combined review in separate steps.

Each review is tied to its arguments, state revision and expiration. A combined review can replace a standalone lock. A late standalone lock or handoff preserves the combined review. The caller must decline it before switching to a narrower action. Confirmation executes only the current review and duplicate confirmations return the existing result. Recognizing a purchase later never reverses an existing freeze or deletes a case.

## Agent and UI agreement

Screen and voice share one verification state. After verification succeeds or the third failed attempt locks the session, the server replaces the bound agent’s system instructions using the same App ID and App Certificate as startup. The update runs after the state write succeeds, outside storage retries. The invite handler also checks for a transition during startup. A failed update leaves the committed result available through the tools.

After a screen notification the agent calls `getSessionState`. Tool results include `verificationStatus` from the server snapshot. The state query also returns the current review status and action kind. A completed or declined decision is associated with its revision so later changes supersede it.

With REST credentials, the server publishes snapshots over RTM. Otherwise the browser requests `GET /api/bank/state` with `Accept: text/event-stream` and the session header. The server uses local events or Redis Pub/Sub to signal changes. The initial signal after subscribing also covers missed events on reconnect. Signals carry no banking data. The browser reads the current snapshot through the authenticated JSON route. Closing the call releases the stream and Redis subscription.

Revisions prevent older UI events from overwriting newer state. The UI also refreshes at voice turn transitions, on reconnect, review expiry and action conflicts. Transcript text never triggers banking operations.

## Deployment boundary

The default single-process memory store resets on restart. Vercel requires `REDIS_URL`. Redis stores one JSON record per session with a fixed 30-minute expiry. Browser capabilities address a record by digest. Tool capabilities include that key plus independent randomness and must match the stored digest. A Lua compare-and-set retries concurrent state transitions. All Agora calls and RTM publishing run outside retries. Real bank integrations also need real authentication and authorization; the published fixture and spoken confirmations are demonstration behavior only.

No live phone dialing is implemented. The fraud-alert entry point demonstrates the conversation in the browser.

## Conversational AI v3

The Agent start/stop routes use the Conversational AI v3 API through `agora-agents` 3 (default host `https://agents.api.agora.io`). They explicitly mint ten-minute tokens with `ConvoAITokenBuilder.buildToken` and pass them as the SDK `authToken` (REST `Authorization: agora token=`) and session `token` (Agent RTC/RTM), so every credential the routes issue keeps the same 600-second lifetime. `start()` returns the v3 session ID, which the browser sends back as `agent_id`; the stop route ends that session with `sessions.stop`. Sessions carry `lifecycle.max_duration_ms` equal to the token lifetime, the `chorus` audio scenario and flat v3 turn detection (`startOfSpeech` / `endOfSpeech`). v3 always delivers transcripts, state, metrics and errors over RTM and enables tools whenever `llm.tools` is set. Function-tool names must match `^[A-Za-z][A-Za-z0-9]{0,63}$`, so tools use camelCase names. `verify:api` exercises the real SDK serialization with intercepted network transport, decodes and verifies actual signed tokens, and checks a 600-second lifetime for browser, REST start, Agent RTC/RTM and REST stop tokens. After screen verification the server refreshes the running Agent with `PATCH /sessions/{id}` `agent.overrides.messages`. The update sends only the refreshed system message: it replaces the system-message prefix, and the engine keeps its own conversation memory, so the call history is not re-sent.
