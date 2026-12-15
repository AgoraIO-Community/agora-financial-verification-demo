# Bank Card Support architecture

The existing Agora RTC media and RTM transcript lifecycle remain in place. Next.js starts the managed agent with server-hosted function tools. The browser holds a session capability; the agent receives a separate tool capability. Neither capability is a real bank identity credential.

## State and tools

`lib/bank-store.ts` owns fictional bank state in a process-global, expiring session store. `lib/bank-types.ts` defines the snapshot and review contracts. Every account operation checks verification and session scope. Unverified snapshots omit card and transaction details. Tool results carry the authoritative snapshot and revision.

`POST /api/bank/session` starts a demo session. `DELETE /api/bank/session` resets it. `GET /api/bank/state` supports initial/reconnect recovery. `POST /api/bank/actions` handles browser actions with `x-demo-session`; `POST /api/bank/tools` handles agent tools with a separate bearer capability. Read the handlers for exact validation and lifecycle behavior.

Preparing a card action creates a review tied to its arguments, state revision and expiration. Confirmation executes that review; repeated requests return the existing result instead of duplicating a case. A recognized-purchase answer never silently reverses an existing freeze or deletes a case. Card verification itself never performs a mutation.

## Agent and UI agreement

The tool response informs the model; RTM publishes state to the scoped browser session. Dynamic views render verification, transactions, pending review and outcome. A browser action uses the same business service and signals the agent to read current state. It does not force the agent to speak a scripted success message. Transcript parsing never performs banking actions.

Revisions prevent older UI events from overwriting newer state. A snapshot fetch on reconnect is recovery, not continuous polling. Missing RTM configuration is an explicit setup error for a complete voice session.

## Deployment boundary

This version has no default Redis or persistent database. It requires a single Node process for shared session state across routes. Process restart or expiration invalidates the session. It is not ready for multi-instance serverless hosting without adapting the state store. Real bank integrations also need real authentication and authorization; the published fixture and spoken confirmations are demonstration behavior only.

No live phone dialing is implemented. The fraud-alert entry point demonstrates the conversation in the browser.
