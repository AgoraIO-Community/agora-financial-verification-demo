# Agora Bank Card Support Demo

Use Node.js 24 and pnpm 9.15.9. Copy `env.local.example` to `.env.local` for local configuration. Keep App Certificate and REST credentials server-side.

Preserve the shared token, invite, stop, RTC and RTM lifecycle. Scenario instructions belong in `lib/agent-config.ts`, tool schemas in `lib/agent-tools.ts`, fictional bank state in `lib/bank-store.ts`, shared snapshots in `lib/bank-types.ts` and UI copy in `lib/presentation.ts`.

This is a tool-backed browser demo with simulated banking data. Verification is a public fixture, not real authentication. Every account action must enforce server-side session scope and verification. Mutations require a current explicit confirmation and safe duplicate handling. Never derive account actions from transcripts or claim real financial actions, phone calls or staff contact.

Keep default storage in one Node process; do not add Redis or a bank provider without a deployment requirement. UI state follows authoritative RTM events with snapshot recovery, not constant polling. Use the shared Agora palette, dynamic banking views and reduced-motion support.

Run `pnpm run verify` after relevant changes. Document actual voice/tool/RTM results separately from mocked tests and builds. Keep README translations, environment example, recipe and architecture consistent. See [README.md](README.md), [RECIPE.md](RECIPE.md) and [build plan](docs/CARD-SUPPORT-BUILD-PLAN.md).
