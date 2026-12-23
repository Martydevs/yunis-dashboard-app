# Tasks

## 1. Auth proxy and server validation

- [x] 1.1 Update `ALLOWED` in `server/api/auth/[...all].ts` to allow `sign-in/email` (`POST`) and `sign-up/email` (`POST`) alongside the existing OTP, `get-session`, and `sign-out` routes, and keep all other unapproved endpoints rejected with 404; verify by checking `server/api/auth/[...all].ts` rejects unapproved routes and forwards only the six allowed routes.
- [x] 1.2 Add JSON parsing, email normalization/format validation, non-empty password checks (minimum 8 chars and max 128 chars on `sign-up/email`), and optional `name` trimming (max 120 chars) in `server/api/auth/[...all].ts` with Spanish 400 error responses; verify invalid payloads return 400 without forwarding upstream.
- [x] 1.3 Update `test/e2e/authz.spec.ts` so `sign-in/email` and `sign-up/email` are tested as exposed (returning 400 on invalid/empty body rather than 404) while `sign-in/social`, `organization/create`, `admin/set-role`, and `update-user` remain 404; verify `bun run test:e2e test/e2e/authz.spec.ts` passes (with test-auth build configured).

## 2. Primary email/password UI and secondary OTP toggle

- [x] 2.1 Create `app/components/auth/PasswordForm.vue` supporting `sign-in` (default) and `sign-up` modes using `authClient.signIn.email` and `authClient.signUp.email`, with accessible Spanish validation, loading state, `aria-invalid`/`aria-describedby`, generic sign-in failure messaging (no account enumeration), and mapping for `INVALID_EMAIL_OR_PASSWORD`, `USER_ALREADY_EXISTS`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `EMAIL_NOT_VERIFIED`, and HTTP 429; emit `signedIn` on success and verify `bun run typecheck` passes.
- [x] 2.2 Update `app/pages/entrar.vue` to render `AuthPasswordForm` as the primary default method and offer a clear secondary control to switch to `AuthOtpForm` (and back to password), keeping `redirectTo` and `onSignedIn` shared across both methods; update page copy to reflect email/password primary and OTP secondary, and verify `bun run typecheck` passes.
- [x] 2.3 Add focused UI/UX verification (unit test or Playwright e2e spec) covering `/entrar`: default view shows email and password fields, switching between sign-in and sign-up modes updates fields/submit label, switching to the secondary email-code option reveals `AuthOtpForm`, and invalid email/short password submissions display Spanish errors without leaving `/entrar`.

## 3. Copy and operator documentation

- [x] 3.1 Update user-facing and operator references that assume OTP-only sign-in (`README.md`, `docs/operations.md`, `server/lib/roles.ts` messages, and `app/pages/reservar.vue` if applicable) to document email/password as primary, email OTP as secondary, the six allowed `/api/auth/*` endpoints, and the Neon Console email/password prerequisite; verify no stale docs claim `sign-in/email` or `sign-up/email` return 404.

## 4. Integration verification

- [x] 4.1 Run `bun run typecheck` and `bun run test:unit` (plus `bun run test:db` if a dev database is configured) and confirm all checks pass.
- [x] 4.2 Run `bun run build:e2e && bun run test:e2e test/e2e/authz.spec.ts` (and the new `/entrar` auth UI test) and confirm all checks pass.

## Workflow follow-up

- After implementation and review, manually verify sign-up, sign-in, invalid credentials, and secondary OTP sign-in against a branch with Neon Managed Better Auth email/password enabled.
- Archive the change once review requirements are satisfied.
