# Proposal

## Why

Clients and staff currently can only sign in and register by waiting for a one-time code delivered via email. Adding email and password authentication as the primary flow reduces sign-in friction and removes dependence on immediate email delivery for routine access, while keeping email OTP available as a secondary option for passwordless access and existing accounts.

## What Changes

- Add email and password sign-in (`sign-in/email`) and account creation (`sign-up/email`) as the primary authentication method on `/entrar`.
- Retain email OTP (`email-otp/send-verification-otp` with `type: 'sign-in'` and `sign-in/email-otp`) as a clearly presented secondary authentication option on `/entrar` so users can still sign in or register with a one-time code.
- Expand the same-origin `/api/auth/*` proxy allowlist to forward `sign-up/email` and `sign-in/email` to Neon Managed Better Auth while continuing to reject unapproved auth endpoints (social login, organizations, admin, password-reset, and user updates) with 404.
- Update the `/entrar` UI copy and form flow to default to email and password (switching between sign-in and sign-up modes) with a secondary trigger to use the email OTP flow.
- Keep server-enforced roles unchanged: new public accounts created through password sign-up or OTP remain `client` accounts with no self-assigned staff access.
- Update `docs/operations.md` and `test/e2e/authz.spec.ts` to reflect the newly allowed auth proxy endpoints and operator notes on Neon Auth email/password configuration.

### Out of Scope / Assumptions

- **Password reset (`forget-password` / `email-otp/reset-password`)**: Not included in this change to keep the proxy surface minimal. Existing passwordless accounts created via OTP can continue using the secondary email OTP option.
- **Email verification gating on sign-up**: Assumes Neon Managed Better Auth continues to manage password hashing and session creation. Operator-triggered `admin:bootstrap` and `admin:recover` continue to require `emailVerified = true` (which users can satisfy via email OTP or provider verification).
- **SMS and social providers**: Remain unsupported.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `identity-access`: Add primary email and password authentication (sign-in and sign-up), reposition email OTP authentication as the secondary method, and update administrator recovery/bootstrap phrasing to allow signing in with either method once verified.

## Impact

- **Auth proxy**: `server/api/auth/[...all].ts` (allowlist updated to include `sign-up/email` and `sign-in/email`; input normalization and safe Spanish error messages).
- **Client UI**: `app/pages/entrar.vue`, new password auth form component (e.g., `app/components/auth/PasswordForm.vue`), and existing `app/components/auth/OtpForm.vue` (reused as the secondary option).
- **Copy & links**: Minor copy updates where the app explicitly instructs users to sign in with an email code (e.g., `app/pages/reservar.vue` if needed, `server/lib/roles.ts` messages, `README.md`, `docs/operations.md`).
- **Tests**: `test/e2e/authz.spec.ts` (update proxy allowlist assertions so `sign-up/email` and `sign-in/email` are no longer asserted as 404, and keep social/org/admin/update-user rejected as 404), plus new unit/component or e2e coverage for `/entrar` mode switching and validation.
- **Dependencies / DB**: No new npm packages (`better-auth` and `@neon/auth` already support email/password) and no schema migrations required (`neon_auth` stores password credentials).
