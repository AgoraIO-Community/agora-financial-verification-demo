# Financial demo: API options and proposed scope

Research checked December 10, 2026. Proposal only; no accounts, credentials, provider calls, financial actions or application changes performed.

## Two development options retained

Both options below are recorded for selection; neither has been approved for implementation.

| Option | Core workflow | Provider |
| --- | --- | --- |
| Bank Account Connection / Financial Onboarding Assistant | Explain connection, open provider UI, retrieve server-confirmed sandbox account result, show masked account and finish | Plaid Sandbox; optional separate Identity Verification scope |
| Small Business Invoice Assistant | Find sample customer, inspect invoices/outstanding balances, prepare invoice, review and explicitly confirm sandbox creation | Intuit QuickBooks Online sandbox |

## Plaid option

Rename/narrow the experience to **Bank Account Connection Assistant** or **Financial Onboarding Assistant**, using **Plaid Sandbox**. The agent helps a visitor connect a fictional bank account through Plaid Link, explains the step, reads the server-confirmed result and finishes with a masked linked-account card. This is a concrete developer workflow; “financial verification” alone leaves unclear whether the app verifies identity, bank ownership, income or creditworthiness.

The current `agora-financial-verification-demo` is a fictional Maple Harbor Bank card-services rehearsal. Its tool array is empty; the public phrases “training pass” and “training fail” only steer the prompt. It cannot authenticate anyone, lock a card or file a dispute. Do not retain that mechanism as real verification.

## Available free testing options

| Provider | Free test capability | Best use here | Boundary |
| --- | --- | --- | --- |
| **Plaid Sandbox** | Free sandbox with synthetic institutions/accounts and unlimited test Items | Bank linking and account-data/ownership-information workflow | Production access and commercial pricing are separate. Sandbox is not real verification. |
| **Stripe Identity** | Test verification sessions simulate outcomes | Guided document-verification onboarding | Identity product onboarding/application is required by its integration guide; not assumed identical to anonymous payment sandbox setup. No real documents needed for the demo. |
| **Persona Sandbox** | Sandbox integration testing without usage charges; selectable pass/fail and sample data | Guided identity-verification flow | Sandbox does not perform real ID verification or extraction; production enablement/pricing are separate. Confirm account/trial access before committing. |

Plaid explicitly describes its sandbox as free and supports Link plus product APIs with test data. Obtain sandbox keys from its Dashboard and keep all test traffic on `sandbox.plaid.com`. Do not use the live-data Trial plan for this public recipe merely because a limited production trial is available. [Plaid sandbox](https://plaid.com/docs/sandbox/), [environment comparison](https://support.plaid.com/hc/en-us/articles/16110110883479-How-are-Sandbox-Production-Trial-plan-and-Limited-Production-different)

Stripe has a hosted/modal Identity verification flow and test-mode integration support. Its setup instructions include account/business setup and an Identity application; confirm actual sandbox entitlement before choosing it. Production pricing/free introductory allowances are not an unlimited free verification service. [Identity integration](https://docs.stripe.com/identity/verify-identity-documents?platform=web&type=modal), [Identity pricing](https://stripe.com/identity)

Persona's sandbox has no verification usage charges and supports forced test outcomes; real checks do not occur. This is appropriate if demonstrating identity verification is itself the selected use case, but adds document/selfie UI complexity to a voice recipe. [Persona environments](https://docs.withpersona.com/environments), [sandbox limitations](https://help.withpersona.com/articles/6I2kGhfPvSuUjYq4z6tpmB/)

## What the Plaid products mean

- **Link:** provider-controlled connection/consent UI. The user interacts with it; the agent never asks for bank passwords or OTPs.
- **Auth:** obtains supported account/routing details for bank-payment integrations. It does not itself move money, lock cards or perform KYC. Avoid requesting raw account numbers if the demo only needs a connected-account summary. [Auth](https://plaid.com/docs/auth/)
- **Identity / Identity Match:** retrieves institution-held owner information or compares supplied details against it. An account connection is not blanket proof of a person's legal identity. Any matching demo must use synthetic reference data and explain precisely what was matched. [Identity](https://plaid.com/docs/identity/)
- **Identity Verification:** separate document/data-source verification product; not required for the recommended simple bank-linking demo. [Product distinction](https://support.plaid.com/hc/en-us/articles/36096303578135-What-s-the-difference-between-Plaid-s-Identity-and-Plaid-s-Identity-Verification-products)

No credit/income eligibility decision, risk score, investment recommendation, payment or financial account change belongs in this MVP.

## Minimal proposed journey

1. Agent explains the fictional financial-onboarding scenario and what linking enables.
2. Visitor explicitly chooses **Connect demo bank**. Server creates a sandbox Link token; browser opens Plaid Link with clearly displayed provider test instructions.
3. Visitor chooses a test account inside Link. No credentials, account numbers, identity documents or codes are spoken to the agent or collected by custom chat fields.
4. Browser sends the short-lived public token to the server. Server exchanges it and retrieves minimal account information; a browser `success` flag alone is not accepted as proof.
5. Server returns a sanitized status and masked account label, publishes the UI change through RTM and makes the same status available to the agent. Agent confirms only the actual sandbox result.
6. Show **Demo account connected** and finish. Cancel/retry/reset are supported; no transfer follows.

Optional only if the name remains “verification”: use seeded account-holder details with Identity Match and display a clearly explained simulated ownership-match result. That is additional scope, not necessary to teach the connection workflow.

## Keep storage minimal

No default Redis/database for a one-session sandbox demonstration. Use server-controlled session scope, short-lived authenticated capabilities and provider-side result retrieval. Keep provider secrets/access tokens out of model context and browser JavaScript. A single-process local implementation may hold ephemeral tokens in server memory; a stateless deployment can use an appropriately encrypted, short-lived HttpOnly session envelope rather than pretend a signed plaintext token hides secrets. Validate this choice against actual token size/lifecycle before implementation.

Do not promise cross-device history or durable linked accounts. Reset should discard application-held session material and remove the sandbox Item where appropriate; failed cleanup must be honest. Provider sandbox retention is separate from browser reset. Persistent financial onboarding would need a secure token store and broader lifecycle controls; that is outside the small recipe.

## Intuit / QuickBooks option

Use a QuickBooks Online sandbox company with sample accounting data. The developer creates an Intuit app, configures OAuth and connects that sandbox company. Keep the app secret, access token and refresh token server-side. QuickBooks holds the customer/invoice records; no duplicate application accounting database is needed. Token refresh and storage still require a deliberate minimal session design.

Suggested MVP: choose a sample customer → list their invoices → explain overdue/outstanding balances using returned amounts/dates → prepare an invoice from allowed sample products/services → show exact line items, taxes and total → obtain confirmation → create the invoice in the sandbox and display its reference. Creating an invoice does not charge a customer, record payment or send email; none of those actions are part of this scope.

Tools are proposed application contracts: `find_customers`, `list_customer_invoices`, `get_invoice_details`, `prepare_invoice`, `create_sandbox_invoice`. Resolve customer/item IDs and amounts on the server, restrict all requests to the sandbox company and preserve duplicate-request protection for invoice creation. UI should be customer/invoice cards and a review form, with concise agent narration and RTM state updates.

Intuit offers developer sandbox companies with sample data for development/non-commercial testing. Its Builder partner tier is uncharged with applicable API limits; do not promise unlimited free production usage or treat sandbox entitlement as permission for arbitrary commercial deployment. The official MCP server is an optional integration route, not a reason to expose every accounting tool to the voice agent. A small HTTP-tool adapter may be simpler for this recipe.

Sources: [QuickBooks sandboxes](https://static.developer.intuit.com/output_html/qbo/docs/develop/sandboxes/manage-your-sandboxes.html), [developer setup](https://static.developer.intuit.com/output_html/qbo/docs/get-started/start-developing-your-app.html), [partner program](https://static.developer.intuit.com/output_html/qbo/docs/get-started/partner-faq.html), [official MCP server](https://github.com/intuit/quickbooks-online-mcp-server).

## KYC API availability

**Plaid: yes, through the separate Identity Verification (IDV) API.** It supports configured identity checks such as data-source, document, phone and selfie checks. Monitor integration can add watchlist/PEP screening. These are components of a KYC workflow, not a guarantee that an application satisfies every compliance obligation. Auth and Identity Match alone are not equivalent to IDV.

Documented IDV endpoints include `/identity_verification/create`, `/identity_verification/get`, `/identity_verification/list` and `/identity_verification/retry`, with status/step webhooks. The provider UI can handle sensitive inputs while the server receives and validates session-scoped status; the voice agent receives only the minimum result and next step. Use only published synthetic test profiles/documents in this demo.

Plaid Sandbox is free, but IDV is not enabled by default. Enable Sandbox under Identity Verification in the Dashboard; template/dashboard access may require a product-access request. Production access, configuration and pricing are separate. Sandbox outcomes simulate verification and do not establish real identity.

Sources: [IDV overview and access](https://plaid.com/docs/identity-verification/), [IDV API](https://plaid.com/docs/api/products/identity-verification/), [sandbox testing](https://plaid.com/docs/identity-verification/testing/).

**Intuit: no general-purpose customer KYC API was found in the reviewed public QuickBooks developer offerings.** Its accounting/payments APIs and any identity/business checks for its own onboarding should not be described as a reusable KYC service. QuickBooks invoicing is therefore the Intuit option; choose a dedicated IDV provider if identity verification is the intended product. This is a documented-availability finding, not a claim about private partner APIs.

## If preserving card support instead

Rename it **Card Support Assistant** and use explicit server stubs for one synthetic transaction inquiry or card-lock request. A Plaid link/Identity result does not supply an issuer card-lock API, and Stripe Identity does not either. Mixing providers to make a pretend lock look real would add complexity without improving the lesson. Keep account actions clearly simulated and use an appropriate authenticated-app context rather than “training pass.”

**Decision needed:** select Plaid bank-account onboarding or QuickBooks invoice assistance. If the goal is specifically KYC, consider Plaid IDV as a distinct version of the onboarding option. No provider account or integration was created by this document update.
