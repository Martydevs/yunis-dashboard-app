# Design

## Context

Yunis Nails uses Neon Managed Better Auth (`@neon/auth/server` on the server and `better-auth/vue` on the client) behind a same-origin Nitro proxy at `server/api/auth/[...all].ts`. Currently the proxy allowlists only four endpoints: `email-otp/send-verification-otp` (restricted to `type: 'sign-in'`), `sign-in/email-otp`, `get-session`, and `sign-out`. The sign-in page `app/pages/entrar.vue` renders `app/components/auth/OtpForm.vue` as the sole authentication method. See [proposal.md](proposal.md) for motivation and scope.

## Goals / Non-Goals

**Goals:**
- Expose `sign-up/email` and `sign-in/email` through the existing `/api/auth/*` proxy without loosening restrictions on unrelated Better Auth endpoints.
- Make email and password (sign-in and sign-up) the default experience on `/entrar`, with email OTP clearly accessible as the secondary option.
- Preserve existing role enforcement, cookie signing (`NUXT_AUTH_COOKIE_SECRET`), session TTL, and `YUNIS_TEST_AUTH=1` e2e test isolation.
- Reuse existing client libraries (`better-auth/vue`) and server helpers (`handleAuthProxyRequest`) with no new dependencies or database migrations.

**Non-Goals:**
- Adding password reset / forgot-password flows (`forget-password`, `email-otp/reset-password`).
- Replacing or deprecating email OTP; existing passwordless accounts continue to use it as the secondary flow.
- Implementing custom password storage in the `public` schema; Neon Managed Better Auth owns credentials in `neon_auth`.
- Supporting SMS or social providers.

## Decisions

### 1. Expand the same-origin `/api/auth/*` allowlist minimally
Add only:
- `'sign-in/email': ['POST']`
- `'sign-up/email': ['POST']`

to `ALLOWED` in `server/api/auth/[...all].ts`. All other endpoints (`sign-in/social`, `organization/*`, `admin/*`, `update-user`, `forget-password`, etc.) remain rejected with 404.

**Why:** Keeps the attack surface small and reuses the existing origin/cookie handling, `cache-control: no-store`, and Neon Auth session cookies.  
**Alternative considered:** Passing through all `/api/auth/*` routes — rejected because it would expose unreviewed Better Auth features such as social login and org/admin endpoints.

### 2. Validate and normalize email/password payloads at the proxy boundary
For `sign-in/email` and `sign-up/email`:
- Parse JSON body safely (400 on malformed JSON).
- Normalize `email` (`trim().toLowerCase()`) and validate format (`<= 254` chars).
- Require non-empty `password` string (and on `sign-up/email`, enforce a minimum length of 8 characters, matching Better Auth defaults; cap excessively long passwords if desired, e.g., 128 chars).
- On `sign-up/email`, optionally accept `name` (trimmed string, max 120 chars); ignore any unexpected role/privilege fields (Neon Auth ignores unknown fields and roles live in `public.user_roles`).
- Rely on Neon Managed Better Auth's built-in password hashing and rate limiting for credential verification; return generic Spanish error messages on the client so sign-in does not leak account existence.

**Why:** Consistent validation at both client and server proxy boundaries with clear Spanish feedback.  
**Alternative considered:** Only client-side validation — rejected because direct API callers would bypass checks.

### 3. Introduce `PasswordForm.vue` and switch methods on `/entrar`
- Create `app/components/auth/PasswordForm.vue` supporting two modes: `sign-in` (default) and `sign-up`, using `authClient.signIn.email({ email, password })` and `authClient.signUp.email({ email, password, name })`.
- Update `app/pages/entrar.vue` to show `AuthPasswordForm` by default as the primary method, and provide a clear secondary button/toggle ("Entrar con código por correo" / "Usar correo y contraseña") to switch to the existing `AuthOtpForm`.
- Both components emit `signedIn`, reusing the existing `onSignedIn()` handler (`refresh()` + safe relative `redirectTo` navigation).
- Keep the existing Spanish, accessible form patterns (`floating-label`, `alert-error alert-soft`, `aria-invalid`, `aria-describedby`, `role="alert"`, focus management, loading spinner on submit).

**Why:** Minimal change to existing components; keeps `OtpForm.vue` focused and reusable without bloating a single SFC.  
**Alternative considered:** Merging password and OTP into a single monolithic form component — rejected for maintainability.

### 4. Error mapping in Spanish without leaking account existence
- In `PasswordForm.vue`, map Better Auth error codes (e.g., `INVALID_EMAIL_OR_PASSWORD`, `USER_ALREADY_EXISTS`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `EMAIL_NOT_VERIFIED`, HTTP 429) to clear Spanish messages.
- For sign-in failures (`INVALID_EMAIL_OR_PASSWORD` or unknown auth error), display a generic message such as `"Correo o contraseña incorrectos."`
- For `EMAIL_NOT_VERIFIED` (if enabled in Neon Console), guide the user to verify or use the secondary email-code option.

**Why:** Aligns with the existing `OtpForm.vue` `describe()` pattern and security requirement against account enumeration.

## Risks / Trade-offs

- **Risk:** Neon Console setting for email/password sign-in/sign-up might be disabled on an environment → **Mitigation:** Document verifying **Sign-up and sign-in with Email** (with password enabled) in `docs/operations.md` and check during manual verification.
- **Risk:** Existing accounts created solely via Email OTP have no password set and cannot use password sign-in initially → **Mitigation:** Keep email OTP prominently accessible as the secondary option on `/entrar` and note this clearly in the UI copy.
- **Risk:** `EMAIL_NOT_VERIFIED` if Neon Auth enforces email verification before password sign-in → **Mitigation:** Map `EMAIL_NOT_VERIFIED` cleanly in `PasswordForm.vue` and point users to the secondary email OTP flow (which also verifies email). Note that `admin:bootstrap` and `admin:recover` already enforce `emailVerified = true`.
- **Risk:** Existing e2e test `test/e2e/authz.spec.ts` asserts that `sign-up/email` and `sign-in/email` return 404 → **Mitigation:** Update the test to assert those routes accept/validate requests (not 404) while continuing to assert unapproved routes return 404.

## Migration Plan

1. Verify Neon Managed Better Auth has Email + Password enabled in dev and production branches.
2. Deploy updated server proxy and frontend bundle (no database migration needed).
3. Smoke test sign-up, sign-in, invalid credentials, and secondary OTP sign-in on `/entrar`.
4. **Rollback:** Revert the commit to restore the 4-endpoint proxy allowlist and OTP-only `/entrar` view; no database rollback required.
