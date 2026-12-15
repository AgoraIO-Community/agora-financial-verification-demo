# Implementation review

## Implemented scope

- Inbound card support and browser fraud-alert conversations using Agora-managed voice agents and server-hosted function tools.
- Six curated fictional profiles with seven transactions per session, stable dates and merchant descriptions. New sessions rotate profiles; active sessions retain their data.
- Server verification, transaction review/selection, explicit action confirmation, card locks, one simulated dispute case per session, travel notices and specialist-handoff records.
- Dynamic banking views using the shared Agora palette, speaker-labeled current-turn captions, a voice visualizer and lightweight reduced-motion-aware effects.
- Structured tool results for the model and scoped HTTP change notifications or RTM snapshots for the browser. No continuous polling or transcript-triggered bank actions.
- Bounded, expiring in-memory sessions; separate browser and agent capabilities; idempotent confirmations and stop handling.

## Design improvements included

Verification does not perform card changes. An action review binds its exact arguments to a state revision and expiration, so an old confirmation cannot execute a changed request. Repeated confirmations return the existing result. Recognizing a charge later does not silently undo a card freeze or delete a case.

Merchant billing descriptors and friendly names give the agent useful facts to explain an unfamiliar charge. The caller decides whether they recognize it; a flagged sample is not a fraud verdict.

The browser follows the server's selected transaction, including selections initiated by the agent. Selecting a purchase focuses its details and recognition controls instead of placing them below a long list. The list initially shows three records with an explicit option to view all seven. Reconnect errors and missing configuration are visible rather than silently displaying stale success.

## Open decisions and next improvements

1. **Hosting** uses local memory by default and shared Redis on Vercel. See the [deployment requirements](../README.md#storage-and-hosting).
2. **Actual outbound calls:** fraud-alert mode is a browser conversation. Real telephone delivery needs a separate configured telephony integration and acceptance test; it is not part of this build.
3. **Real authentication:** the visible sample profile and model-interpreted spoken confirmation demonstrate flow, not authorization for a real bank account. An actual integration should use its existing authenticated customer session and appropriate transaction approval. Session-bound HTTP access and RTC token allocation do not establish provider-enforced per-channel RTM permissions; review those permissions before sending real account data.
4. **Unexpected start failures:** an uncertain provider start is held rather than retried blindly. A production extension should reconcile provider sessions before offering a retry; current unattended agents have an idle timeout.
5. **Human speech acceptance:** automated text turns exercise the managed agent and tools, but a human microphone session is still needed to assess interruptions, date/digit recognition and spoken pacing.

Travel notices and human handoffs remain clearly fictional capabilities. No real staff contact, card change or reimbursement is promised.

## Validation

- Chrome with synthetic microphone audio and a managed Agora agent exercised travel notice confirmation by click in both memory and Redis modes. The agent acknowledged the saved notice. Declining a subsequent change preserved the earlier destination. The fraud-alert run displayed the flagged transaction before the caller replied.
- In a separate controlled check, a delayed tool callback during a quiet interval refreshed the transaction view without another speech turn.

- Type checking, lint, mock bank/HTTP regressions and independent lifecycle/confirmation probes passed during development.
- Production webpack build passed; default Turbopack encountered a sandbox helper-port permission error.
- Initial live browser test connected to Agora, received agent captions, sent click updates to the agent, and observed actual `get_session_state` callbacks through the public HTTPS tunnel.
- A natural-language confirmation sent through the supported toolkit text-input path triggered the actual managed agent's `confirm_bank_action` callback and an updated case receipt/card state.
- The varied-fixture fraud-alert run exercised actual managed-agent verification, flagged-purchase retrieval, transaction selection, an unrecognized response with a native boolean argument, a prepared lock/case and a separate confirmation. A premature case attempt was rejected by the server and the model recovered through the required tool sequence.
- Final source checks and webpack production build passed after session-bound token allocation and focused transaction views. A resumed isolated browser was launched with audio muted before the agent started; a different profile completed verification and displayed the focused transaction through RTM. Mobile sidebar width was verified at 342px on a 390px viewport. Final CSS also corrects inherited visualizer sizing and retains the ended-session heading.
- Desktop and mobile views were inspected; screenshots are in `.github/images`. No human microphone speech or telephone call has been tested. All test agents, browsers, local servers and the temporary tunnel were stopped.
