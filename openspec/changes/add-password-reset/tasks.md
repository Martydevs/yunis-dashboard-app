# Tasks

## 1. Server Auth Proxy

- [x] 1.1 Update `server/api/auth/[...all].ts` to allow `POST email-otp/reset-password` in `ALLOWED` and allow `type: 'forget-password'` alongside `type: 'sign-in'` on `email-otp/send-verification-otp` (continuing to reject all other OTP types and unapproved endpoints with `400`/`404`).
- [x] 1.2 Add normalization and validation in `server/api/auth/[...all].ts` for `email-otp/send-verification-otp` (normalize `email`, forward only `{ email, type }`, reuse `consumeOtpSend(email)`) and `email-otp/reset-password` (normalize `email`, validate 6-digit `otp`, validate `password` length 8–128, forward only `{ email, otp, password }`, keep `cache-control: no-store`, never log secrets).

## 2. Password Reset UI

- [x] 2.1 Create `app/components/auth/ResetPasswordForm.vue` styled with the project's daisyUI classes (`surface-panel p-6`, `floating-label`, `input-lg`, `alert-soft`, `btn-primary`, `btn-ghost`, Lucide icons) implementing the two-step reset flow (`email` → `code` + new password + confirm password with show/hide toggle, inline Spanish validation, anti-enumeration notice, focus management, and input clearing on step change/success).
- [x] 2.2 Update `app/components/auth/PasswordForm.vue` to emit `forgotPassword(email)` from a cleanly placed `¿Olvidaste tu contraseña?` button beneath the password input in sign-in mode only, and accept optional `initialEmail` and `initialNotice` props to display the post-reset success banner.
- [x] 2.3 Update `app/pages/entrar.vue` to add `'reset'` to `AuthMethod`, render `<AuthResetPasswordForm />` with matching heading/description copy, pre-fill the typed email when transitioning from sign-in to reset, and return to sign-in mode with a success notice on `resetComplete`.

## 3. Tests & Documentation

- [x] 3.1 Update `test/e2e/authz.spec.ts` to replace the assertion expecting `type: 'forget-password'` to fail with `400`, verify unsupported OTP types (e.g. `type: 'email-verification'`) remain `400`, and verify `email-otp/reset-password` returns `404` on `GET` and `400` on empty/malformed `POST` payloads (bad email, non-6-digit OTP, short/long password).
- [x] 3.2 Add Playwright UI and axe-core accessibility coverage in `test/e2e/auth-ui.spec.ts` for navigating to reset password from sign-in, email pre-fill, validation errors (invalid email, invalid OTP, weak password, mismatch), show/hide password toggle, neutral confirmation state (mocked), and returning to sign-in.
- [x] 3.3 Update `docs/operations.md` with a brief note on self-service password reset via email OTP (shared `auth_email_throttle` limit and manual smoke-test step).

## 4. Verification

- [ ] 4.1 Run typecheck, unit tests, and relevant Playwright E2E tests (`authz.spec.ts` and `auth-ui.spec.ts`) and verify zero regressions or axe violations.
