# Design

## Context

The app already authenticates users via Neon Managed Better Auth through a strict same-origin proxy at `server/api/auth/[...all].ts`, paired with `authClient` (`app/utils/auth-client.ts`) configured with `emailOTPClient()`. Two prior changes established the current auth surface:

- `add-email-password-auth`: Added `sign-in/email` and `sign-up/email` as primary access on `/entrar` (`app/components/auth/PasswordForm.vue`), keeping email OTP (`app/components/auth/OtpForm.vue`) as a secondary method.
- `add-admin-user-password`: Added admin-initiated password assignment (`POST /api/admin/users/[id]/password`) in `/panel/usuarios` via `AssignPasswordDialog.vue`.

Because `emailOTPClient()` is already installed on the client and Neon Managed Better Auth natively supports email OTP password resets, self-service password reset can reuse the exact same transport, rate limiter (`server/lib/otp-throttle.ts`), and card/form visual language on `/entrar`.

## Goals / Non-Goals

**Goals:**
- Provide a clean, self-service, two-step password reset flow directly inside `/entrar` without adding new routes or dependencies.
- Reuse Neon Managed Better Auth's email OTP reset endpoints and the existing `consumeOtpSend(email)` throttle.
- Enforce strict server-side validation, body allowlisting, `cache-control: no-store`, and anti-enumeration messaging.
- Match the project's Spanish UI copy, daisyUI component classes (`surface-panel`, `floating-label`, `input-lg`, `alert-soft`, `btn-primary`, `btn-ghost`), Lucide icons, and accessibility standards (labels, `aria-invalid`, `aria-describedby`, focus management, axe-core clean).

**Non-Goals:**
- Link-based password reset tokens or external redirect URLs.
- Auto-login immediately after resetting a password.
- Storing passwords, reset codes, or reset tokens in `public` PostgreSQL tables.
- Modifying `/api/auth/admin/*` proxy restrictions.

## Decisions

### 1. Email OTP reset endpoints over link-based reset
- **Choice**: Use `POST /api/auth/email-otp/send-verification-otp` with `{ email, type: 'forget-password' }` and `POST /api/auth/email-otp/reset-password` with `{ email, otp, password }`.
- **Rationale**: Reuses the already-configured `emailOTPClient()` plugin and Neon Auth's OTP email delivery. Avoids callback URL allowlist drift and new routes.

### 2. Server proxy allowlist & validation (`server/api/auth/[...all].ts`)
- **Allowlist update**:
  - Add `'email-otp/reset-password': ['POST']` to `ALLOWED`.
  - Allow `parsed.type === 'sign-in' || parsed.type === 'forget-password'` on `email-otp/send-verification-otp`; reject all other `type` values with `400` (`'Tipo de código no disponible.'`).
- **Rate limiting**:
  - Both `'sign-in'` and `'forget-password'` OTP sends pass through the existing `consumeOtpSend(email)` counter (`auth_email_throttle`, 5 sends / 15 min per normalized email).
- **Body rewriting**:
  - For `email-otp/send-verification-otp`, forward only `{ email, type }` after normalizing `email`.
  - For `email-otp/reset-password`, validate:
    - `email`: normalized via `normalizeEmail(parsed.email)`
    - `otp`: trimmed string matching `/^\d{6}$/`
    - `password`: string length `PASSWORD_MIN_LENGTH` (8) to `PASSWORD_MAX_LENGTH` (128)
    - Rewrite body to `{ email, otp, password }` so extra fields are stripped.
- **Headers & errors**:
  - Keep `cache-control: no-store` on all proxy responses.
  - Never log `password` or `otp`.
  - Return clear Spanish `400` / `429` JSON errors using the existing `reject()` helper.

### 3. UI placement & component structure
- **Route**: Keep everything on `/entrar` (`app/pages/entrar.vue`). Extend `AuthMethod` to `'password' | 'otp' | 'reset'`.
  - When `method === 'reset'`:
    - Heading: `'Restablecer contraseña'`
    - Description: `'Te enviaremos un código de 6 dígitos a tu correo para elegir una nueva contraseña.'`
    - Render `<AuthResetPasswordForm :initial-email="prefilledEmail" @reset-complete="onPasswordReset" @cancel="method = 'password'" />`
    - Hide the "Entrar con código por correo" switcher button while in `'reset'` mode so the footer shows a single clear `"Volver a iniciar sesión"` button (`btn btn-outline w-full`).
- **Trigger in `app/components/auth/PasswordForm.vue`**:
  - In **sign-in mode only** (`!isSignUp`), place a clean right-aligned text button immediately beneath the password `floating-label`:
    - `<button type="button" class="btn btn-link btn-sm self-end px-0 font-normal text-muted-content no-underline hover:text-primary" @click="emit('forgotPassword', email)">¿Olvidaste tu contraseña?</button>`
  - Keeping it right under the password input follows standard login UX without cluttering the `Iniciar sesión / Crear cuenta` segmented toggle or adding extra chrome.
  - Accept optional props `initialEmail?: string` and `initialNotice?: string | null` so returning from a successful reset pre-fills the user's email and shows an `alert alert-success alert-soft` status banner (`role="status"`).
- **New component `app/components/auth/ResetPasswordForm.vue`**:
  - Mirrors `OtpForm.vue` and `PasswordForm.vue` inside a `surface-panel p-6` card.
  - **Step 1 (`'email'`)**:
    - `label.floating-label` → email `input.input.input-lg.w-full` (`autocomplete="email"`, `inputmode="email"`).
    - Primary submit: `btn btn-primary btn-lg` (`'Enviar código'` / `'Enviando código…'`).
    - On success, advance to `'code'` step, clear code/passwords, show neutral anti-enumeration notice:
      `'Si existe una cuenta con ese correo, te enviamos un código de 6 dígitos. Vence en unos minutos y solo sirve una vez.'`
    - Focus moves to `codeInput` on `nextTick()`.
  - **Step 2 (`'code'`)**:
    - 6-digit OTP input (`input.input.input-lg.w-full.text-center.text-2xl.tracking-[0.5em]`, `inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength="6"`).
    - New password input (`input.input.input-lg.w-full`, `autocomplete="new-password"`, `minlength="8"`, `maxlength="128"`) with accessible show/hide toggle (`Eye` / `EyeOff` from `@lucide/vue`, `aria-label`, `aria-pressed`) and helper hint `'Mínimo 8 caracteres.'`.
    - Confirm password input (`input.input.input-lg.w-full`, `autocomplete="new-password"`) validated client-side to match new password.
    - Primary submit: `btn btn-primary btn-lg` (`'Guardar nueva contraseña'` / `'Guardando…'`).
    - Secondary row (`flex flex-wrap justify-between gap-2`): `'Cambiar correo'` and `'Reenviar código'` (`btn btn-ghost btn-sm`).
    - On error (`INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `429`, network failure), display safe Spanish `alert alert-error alert-soft` (`role="alert"`) and focus the relevant input. Never reveal whether the email exists.
    - On success, emit `resetComplete(normalizedEmail)`. Parent switches `method = 'password'`, sets `prefilledEmail`, and sets `resetNotice = 'Actualizamos tu contraseña. Ya puedes iniciar sesión con tu nueva contraseña.'`.

### 4. Security & anti-enumeration
- Step 1 always renders the same neutral confirmation text (`'Si existe una cuenta con ese correo…'`) when the proxy returns `2xx`.
- Rate limiting (`consumeOtpSend`) applies identically whether the email exists or not, returning `429` with the existing Spanish rate-limit message.
- Step 2 clears password fields from reactive state on completion or when switching back to Step 1 (`changeEmail`).
- `authz.spec.ts` asserts that `email-otp/reset-password` rejects malformed inputs with `400`, `email-otp/send-verification-otp` rejects unsupported types (e.g. `type: 'email-verification'`) with `400`, and `/api/auth/admin/*` and unapproved endpoints remain `404`.

## Risks / Trade-offs

- **Shared OTP throttle bucket**: `'sign-in'` and `'forget-password'` share `consumeOtpSend(email)` (5 sends / 15 min). This prevents attackers from doubling email volume by alternating types, while remaining generous for normal users.
- **Neon Auth provider behavior for unknown emails**: If Neon Managed Better Auth returns a non-2xx error on `send-verification-otp` for an unknown email in any future version, we should treat it cleanly without leaking account existence (verified during implementation against the configured Neon Auth endpoint).
- **OTP-only accounts**: Users who originally registered via email OTP can use this same flow to set their first password, since Better Auth's `email-otp/reset-password` sets/replaces the password credential for the account.
