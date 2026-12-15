# Bank Card Support architecture

The existing Agora RTC media and RTM transcript lifecycle remain in place. Next.js starts the managed agent with server-hosted function tools. The browser holds a session capability; the agent receives a separate tool capability. Neither capability is a real bank identity credential.

## State and tools

`lib/bank-store.ts` owns fictional bank state using [expiring session storage](lib/bank-storage.ts). `lib/bank-types.ts` defines the snapshot and review contracts. Every account operation checks verification and session scope. Unverified snapshots omit card and transaction details. Tool results carry the authoritative snapshot and revision.

`POST /api/bank/session` starts a demo session. `DELETE /api/bank/session` resets it. `GET /api/bank/state` supports initial/reconnect recovery. `POST /api/bank/actions` handles browser actions with `x-demo-session`; `POST /api/bank/tools` handles agent tools with a separate bearer capability. Read the handlers for exact validation and lifecycle behavior.

Preparing a card action creates a review tied to its arguments, state revision and expiration. Confirmation executes that review; repeated requests return the existing result instead of duplicating a case. A recognized-purchase answer never silently reverses an existing freeze or deletes a case. Card verification itself never performs a mutation.

## Agent and UI agreement

Screen and voice share one verification state. After verification succeeds or the third failed attempt locks the session, the server replaces the bound agent’s system instructions using the same App ID and App Certificate as startup. The update runs after the state write succeeds, outside storage retries. The invite handler also checks for a transition during startup. A failed update leaves the committed result available through the tools.

After a screen notification the agent calls `get_session_state`. Tool results include `verificationStatus` from the server snapshot. The state query also returns the current review status and action kind. A completed or declined decision is associated with its revision so later changes supersede it.

With REST credentials, the server publishes snapshots over RTM. Otherwise the browser requests `GET /api/bank/state` with `Accept: text/event-stream` and the session header. The server uses local events or Redis Pub/Sub to signal changes. The initial signal after subscribing also covers missed events on reconnect. Signals carry no banking data. The browser reads the current snapshot through the authenticated JSON route. Closing the call releases the stream and Redis subscription.

Revisions prevent older UI events from overwriting newer state. The UI also refreshes at voice turn transitions, on reconnect, review expiry and action conflicts. Transcript text never triggers banking operations.

## Deployment boundary

The default single-process memory store resets on restart. Vercel requires `REDIS_URL`. Redis stores one JSON record per session with a fixed 30-minute expiry. Browser capabilities address a record by digest. Tool capabilities include that key plus independent randomness and must match the stored digest. A Lua compare-and-set retries concurrent state transitions. All Agora calls and RTM publishing run outside retries. Real bank integrations also need real authentication and authorization; the published fixture and spoken confirmations are demonstration behavior only.

No live phone dialing is implemented. The fraud-alert entry point demonstrates the conversation in the browser.
