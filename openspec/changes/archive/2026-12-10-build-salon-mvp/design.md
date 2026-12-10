# Design

## Context

Nuxt 4 starter has Tailwind v4, daisyUI, Nuxt Fonts and Nuxt Icon configured; the index currently contains example buttons. There is no database, identity, storage or business domain. See proposal.md.

## Goals / Non-Goals

**Goals:** Server-enforced permissions, durable data, conflict-safe scheduling, responsive accessible workflows, deployable integrations, and documented operations.

**Non-Goals:** Payment processing, banking, SMS OTP, automatic appointment confirmation, multi-salon tenancy, and analytics beyond sales history.

## Decisions

- Use Nitro server endpoints as the only trusted boundary and Neon Postgres with migrations for users, roles, OTP/session state, appointments, sales, and design metadata. Use parameterized queries and transactions. Never put database or provider secrets in browser bundles.
- Use a maintained email-OTP authentication implementation compatible with Neon Postgres and Nuxt, with secure HTTP-only cookies. Hash and expire codes, rate-limit issuance and verification, and invalidate codes after use. Bootstrap the first admin through a documented server-side command; no public role assignment. Email delivery is an external provider configured via environment variables; Neon is not an email delivery service.
- Administrators manage all operational domains and role assignments. Accountants access sales only; clients can request and see their own appointments. Enforce this on every server operation, not just navigation. Roles are stored server-side and checked on each protected request so changes take effect immediately. Serialize administrator role mutations in Postgres so the last administrator cannot be demoted. Provide a documented deployment-operator command that promotes an existing verified account for recovery without an administrator session.
- Model a single salon resource with configurable business hours, timezone, appointment duration, and closures. Store instants in UTC; display in the salon timezone. Clients submit requests only within configured availability, and pending requests do not reserve slots. Confirmation, confirmed creation, and rescheduling validate the full interval in a transaction that locks the salon settings row against concurrent schedule changes. Enforce non-overlap of confirmed intervals with a database constraint. Return an explanation on rejection and leave the record unchanged. Schedule changes do not move or cancel confirmed appointments; staff can do so explicitly, and canceled records stay in history.
- Before implementing appointments, confirm the selected SVAR Vue Calendar package's license permits the intended deployment and verify client-only rendering in a minimal Nuxt production build with SSR enabled. Once verified, load SVAR on the client in the staff appointment view, keeping server-rendered accessible loading and error states.
- Sales use integer minor units plus currency, sale date, description and optional client reference; edits and voids preserve history. Dates, currency and hours are salon configuration, not guessed business facts. Do not store card or bank details.
- Store image bytes in a private, durable S3-compatible object store, not Neon or ephemeral local disk; keep object keys and metadata in Postgres. Validate file type and size server-side, restrict uploads to admins, remove failed uploads, and manage orphan cleanup. Serve public images through Nitro, checking current publication on every request and streaming from private storage without issuing direct or presigned object URLs. Set `Cache-Control: no-store` on public catalog and image responses; do not cache them in Nitro or at the CDN.
- Use existing Tailwind/daisyUI with named light and dark themes, pink accent, white/light and dark-grey bases, Montserrat via Nuxt Fonts, and Lucide via Nuxt Icon. Server-render the public catalog; paginate lists and defer calendar code. Implement responsive mobile-first navigation and keyboard-accessible controls.

## Risks / Trade-offs

- Email and object storage need real provider accounts and credentials; setup must fail clearly rather than simulate delivery or persistence.
- Calendar licensing and SSR compatibility need verification before implementation; incompatibility requires a decision rather than a silent substitution.
- Timezones, daylight-saving transitions and concurrent confirmation can cause double booking unless covered by integration tests and database-enforced conflict checks.
- Public media and OTP endpoints require abuse limits, access control, and deployment-specific secure-cookie and proxy configuration.
