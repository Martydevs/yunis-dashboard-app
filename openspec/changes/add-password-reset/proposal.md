# Proposal

## Why

Users who sign in with email and password currently have no self-service way to recover access if they forget their password—they must either rely on the secondary email OTP sign-in option or ask an administrator to assign a new password from `/panel/usuarios`. Adding a self-service password reset flow on `/entrar` using the existing email OTP mechanism managed by Neon Managed Better Auth completes the email/password experience while keeping the auth proxy surface tightly allowlisted, rate-limited, and consistent with the project's Spanish UI and daisyUI design system.

## What Changes

- Expand the same-origin `/api/auth/*` proxy (`server/api/auth/[...all].ts`) to allow:
  - `POST /api/auth/email-otp/send-verification-otp` with `type: 'forget-password'` (in addition to `'sign-in'`), reusing the existing `consumeOtpSend(email)` rate limiter.
  - `POST /api/auth/email-otp/reset-password` with validated `{ email, otp, password }` (valid email, 6-digit numeric OTP, 8–128 character password), rewriting the forwarded body to only those fields and returning safe Spanish error messages with `cache-control: no-store`.
- Continue rejecting unapproved auth endpoints (social login, organizations, admin, user updates, and unsupported OTP types such as `email-verification`) with `404` / `400`.
- Add a dedicated, project-styled component `app/components/auth/ResetPasswordForm.vue` implementing a two-step email OTP reset flow:
  1. **Solicitar código**: Email input (`floating-label`, `input-lg`) that triggers `authClient.emailOtp.sendVerificationOtp({ email, type: 'forget-password' })` and displays a neutral Spanish confirmation notice without revealing whether an account exists.
  2. **Nueva contraseña**: 6-digit OTP input (`autocomplete="one-time-code"`, wide tracking matching `OtpForm.vue`), new password input (8–128 chars, show/hide toggle), and confirmation password input with inline Spanish validation, submitting via `authClient.emailOtp.resetPassword({ email, otp, password })`.
- Place the entry point cleanly in `app/components/auth/PasswordForm.vue` (a subtle `¿Olvidaste tu contraseña?` button aligned beneath the password field in sign-in mode only) and wire it into `app/pages/entrar.vue` as a third `AuthMethod` (`'password' | 'otp' | 'reset'`), pre-filling any email already typed and showing a success notice upon returning to sign-in after a completed reset.
- Update `test/e2e/authz.spec.ts` (replacing the assertion that rejects `type: 'forget-password'` with validation tests for both reset endpoints, while keeping unapproved OTP types and `/api/auth/admin/*` rejected), add UI/accessibility Playwright coverage for the reset flow in `test/e2e/auth-ui.spec.ts`, and document the flow and Neon Auth verification step in `docs/operations.md`.

### Out of Scope / Assumptions

- **Link-based reset (`forget-password` / `reset-password/:token`)**: Excluded; using Neon Managed Better Auth's email OTP reset (`type: 'forget-password'` + `email-otp/reset-password`) reuses the existing `emailOTPClient()` plugin and `auth_email_throttle` table with no new redirect/callback URL configuration or email template changes.
- **Automatic sign-in after password reset**: Excluded; after resetting the password, the user is returned to the sign-in form with their email pre-filled and a success notice so session creation remains explicit and compatible with Better Auth's reset endpoint behavior.
- **Direct writes to `neon_auth` tables**: Forbidden; Neon Managed Better Auth continues to own OTP generation, expiry, attempt limits, password hashing, and credential storage.
- **Changing password while already signed in**: Out of scope (users can use the reset flow or have an admin assign a password in `/panel/usuarios`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `identity-access`: Add self-service password reset via email OTP (`forget-password` + `email-otp/reset-password`) with rate limiting, anti-enumeration responses, input validation, and Spanish UI on `/entrar`.

## Impact

- **Auth proxy**: `server/api/auth/[...all].ts` (allow `email-otp/reset-password` and `type: 'forget-password'` on `email-otp/send-verification-otp`, add input normalization/validation, keep `cache-control: no-store`).
- **Client UI**:
  - New `app/components/auth/ResetPasswordForm.vue` (two-step form styled with `surface-panel`, `floating-label`, `input-lg`, `alert-soft`, `btn-primary`, and Lucide icons).
  - Updated `app/components/auth/PasswordForm.vue` (add `¿Olvidaste tu contraseña?` trigger in sign-in mode, optional initial email / reset-success notice props or model).
  - Updated `app/pages/entrar.vue` (add `'reset'` method state, dynamic heading/description copy, pre-filled email handoff, and return-to-sign-in confirmation notice).
- **Tests**: Updated `test/e2e/authz.spec.ts` and new E2E + axe-core checks in `test/e2e/auth-ui.spec.ts` (or a dedicated spec) covering mode navigation, validation, show/hide toggle, error states, and responsive layout.
- **Documentation**: Updated `docs/operations.md` with self-service password reset notes and manual verification checklist.
- **Dependencies / DB**: No new npm packages (`better-auth` and `emailOTPClient()` already support `forget-password` and `resetPassword`) and no schema migrations required (`auth_email_throttle` and `neon_auth` are reused as-is).
