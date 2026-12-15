# Bank Card Support Assistant

Status: browser implementation completed; see [validation and open decisions](IMPLEMENTATION-REVIEW.md). This replaces the bank-linking and invoicing proposals for this recipe. Keep the existing repository name until a coordinated rename is agreed.

## Customer problem

A customer needs help with an unfamiliar purchase, a lost card, or an upcoming trip. The assistant verifies the fictional caller, retrieves the relevant information, and completes a clearly simulated banking action. A second entry point demonstrates an agent initiating a fraud-alert conversation about a flagged purchase.

Use Agora voice sessions, server-side tools and RTM UI events. Keep the existing Maple Harbor Bank fictional identity. Write original prompts and implementation for the existing Next.js architecture.

## Supported journeys

### Inbound card support

1. User selects a scenario and starts a browser voice session.
2. Agent collects a fictional name, date of birth and four-digit demo card suffix. Show sample details on the landing screen; never request real banking credentials, full card numbers, PINs or security codes.
3. A verification tool checks a seeded profile server-side. Provide a published success fixture and failure fixture; three failed attempts lock verification for that session. This is a simulation, not production authentication.
4. After verification, support these paths:
   - Unfamiliar charge: retrieve the seeded purchase and merchant details, ask whether it was theirs, then record the answer. If unrecognized, explain and confirm the proposed card freeze and case creation before executing them.
   - Lost card: confirm the request, lock the simulated card and return its updated status.
   - Travel notice: collect destination and return date, validate them against the current date and a documented demo duration limit, then save the notice. A locked card cannot receive an effective travel notice.
   - Other request: create a simulated specialist handoff with reason and conversation summary. Do not merely announce a handoff without a stored record.
5. Show the resulting card status, notice or case reference, offer one concise follow-up, and end when the user is finished.

### Fraud-alert conversation

The landing page offers a separate fraud-alert scenario. In the browser version, the agent starts the conversation as if calling about flagged activity; label this a browser simulation rather than a phone call.

Verify the fictional caller before revealing transaction details. Retrieve the flagged purchase and ask whether they recognize it. A recognized purchase is marked reviewed; an unrecognized purchase leads to a confirmed card lock and loss-prevention case. Allow a travel notice where appropriate. If the user declines to continue, end without changing the account or promising a callback that was not scheduled.

Actual outbound telephone delivery is a separate integration milestone using verified Agora Preview contracts and user-configured telephony. Do not make SIP setup a prerequisite for the core browser recipe or claim a real outbound call until it has been tested.

## Proposed tool contracts

| Tool | Responsibility |
| --- | --- |
| `verify_demo_customer` | Validate fixture details; return verified/failed/locked-out and remaining attempts. |
| `get_card_summary` | Return only the verified session's masked card and current status. |
| `get_recent_transactions` | Return seeded transactions with stable IDs, merchant, amount, currency and date. |
| `get_flagged_transaction` | Return the scoped purchase for the fraud-alert scenario. |
| `record_transaction_response` | Persist recognized/unrecognized status; return the next permitted action. |
| `lock_card_and_open_case` | Execute the confirmed freeze/case operation atomically and idempotently. |
| `lock_card` | Execute a confirmed lost-card freeze without creating a duplicate case. |
| `set_travel_notice` | Validate and save destination and dates on an active card. |
| `request_specialist_handoff` | Save a simulated queue assignment, reason and summary; return a reference. |

All business tools enforce verification and session ownership on the server. The model cannot bypass these checks by asserting that the customer is verified. Separate verification from account mutations so the contract is clear to developers.

Results contain an explicit success/error status, safe data, state revision and permitted next step. Tool descriptions and JSON schemas are sent through the supported Agora start configuration. Tool handlers return structured results to the model and publish the same authoritative state to the browser through RTM. Transcript parsing never triggers account actions. Click actions use the same server validation and confirmation rules, then synchronize the agent through the supported interaction path.

## UI

- Landing: choose card support or fraud alert, view fictional test details, start voice.
- During the call: compact voice visualizer and clearly labeled full-turn captions for caller and assistant.
- Main content: masked card, verification progress and a transaction card. Show details only after server verification.
- Contextual panels: selected purchase, travel-date form or confirmation of a proposed card action. Let users click or speak selections.
- Completion: card locked/active status, saved travel notice, or case/handoff reference and a clear simulated label.
- Responsive single-column layout on mobile; avoid a persistent transcript dashboard.
- RTM drives updates; a one-time authorized snapshot on reconnect recovers missed events without constant polling. Ignore older revisions.

## Lightweight state and configuration

Use seeded fictional records and per-session server memory for the single-instance demo. No Plaid, QuickBooks, bank account, paid financial API or Redis is required. Keep the adapter boundary clear so developers can replace the mock bank with their own authenticated service.

Session state includes verification attempts, card status, transaction response, travel notice, case and handoff records, and mutation deduplication keys. Expire and reset this state explicitly. Reset starts a fresh demo; it must not silently undo actions during an active session. Duplicate deliveries must not create duplicate cases. A later recognized response must not automatically reopen a frozen card or erase a case.

Memory mode is not shared across serverless instances. Document single-instance hosting accurately; choose shared storage only if a multi-instance deployment becomes a requirement. Do not imply localStorage is the banking source of truth.

## Prompt behavior

One question at a time and usually one or two short spoken sentences. Read amounts and dates naturally; speak time ranges with “to.” Use tool-returned merchant details, status and case references. Never claim a successful action before its tool succeeds. No promises of reimbursement, real fraud detection, real staff follow-up or guaranteed prevention of future charges. Travel-notice effects are fictional demo behavior, not a claim about every issuer.

## Acceptance checks

- Successful verification, invalid inputs, failed checks and three-attempt lockout.
- Every business endpoint rejects unverified and cross-session requests.
- Lost-card lock, recognized purchase, unrecognized purchase with one case, travel notice and recorded handoff.
- Explicit confirmation before mutations; duplicate execution returns the existing result.
- Locked cards reject travel notices; later answers do not silently reverse a freeze.
- Server result, spoken response and RTM UI state agree; no transcript-triggered writes.
- Separate browser sessions cannot view or mutate each other's fixtures.
- Reconnect, reset and delayed/out-of-order events behave predictably.
- Both browser scenarios work on desktop/mobile with concise speech and clear turn labels.
- Report mocked tests, production build and actual voice/tool/RTM acceptance separately. Telephone calls require their own evidence.

## Implementation sequence

1. Implement the mock bank service, scoped session state and business-rule tests.
2. Wire Agora tool contracts and HTTP handlers, then verify a real voice-to-tool result.
3. Build card/transaction/confirmation UI with RTM updates and click parity.
4. Add the fraud-alert browser entry point and finish scenario acceptance.
5. Update recipe, environment examples and translated README descriptions with accurate capabilities and hosting limits.

## Fixture variety

Each new session selects a coherent fictional customer/card and transaction history from a curated catalog. Profiles, card suffixes, merchants, locations, amounts and purchase dates vary; the active session remains stable. The landing/session UI shows the sample verification details for that session. Keep transaction details hidden until server verification. Merchant descriptors and friendly business names provide useful context when a caller does not recognize a charge. The caller still determines whether they recognize the purchase; the agent must not invent fraud conclusions. Tests use deterministic fixture selection while the normal experience varies. No real customer records or generated banking claims are needed.
