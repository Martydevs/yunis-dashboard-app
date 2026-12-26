# Yunis Nails — operations guide

Everything an operator needs to configure, deploy and maintain the app. UI copy is Spanish;
this document is for operators and developers.

## 1. Providers and credentials

| Provider | Used for | Where to get it |
| --- | --- | --- |
| **Neon Postgres** | All application data (`public` schema) | Neon Console → Connect, or `neon env pull` |
| **Neon Managed Better Auth** | Users, sessions, email/password and email OTP (`neon_auth` schema, managed by Neon) | Neon Console → Project → Branch → Auth |
| **Neon Object Storage** | Design images (private, S3-compatible) | Branch storage endpoint + a credential with `storage:read` and `storage:write` |
| **Resend** *(optional)* | Branded Spanish OTP emails via the `send.otp` webhook | resend.com → API keys + a verified sending domain |

Without the webhook, Neon delivers OTP codes with its built-in email provider (Neon template).

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `NUXT_DATABASE_URL` | yes | Pooled connection string, `sslmode=require` (the app pins `verify-full`). |
| `NUXT_DATABASE_POOL_MAX` | no | Max connections per server instance (default 10). |
| `NUXT_AUTH_URL` | yes | Branch Managed Better Auth URL (`https://ep-…neonauth…/neondb/auth`). |
| `NUXT_AUTH_COOKIE_SECRET` | yes | 32+ random chars (`openssl rand -base64 32`). Signs the session-data cookie minted by the app's auth proxy. Rotating it signs everyone out at their next request. |
| `NUXT_AUTH_SESSION_TTL` | no | Seconds (10–300, default 60) a signed session-data cookie is trusted before re-validating with Neon Auth. |
| `NUXT_AWS_ENDPOINT_URL_S3` | yes | Branch storage endpoint. |
| `NUXT_AWS_REGION` | yes | e.g. `us-east-2`. |
| `NUXT_AWS_ACCESS_KEY_ID` / `NUXT_AWS_SECRET_ACCESS_KEY` | yes | Storage credential (`token_id` / `s3_secret_access_key`). |
| `NUXT_BUCKET` | yes | **Private** bucket. Uploads are refused if the bucket allows anonymous reads. |
| `NUXT_RESEND_API_KEY`, `NUXT_EMAIL_FROM` | only with webhook | `EMAIL_FROM` like `Yunis Nails <no-reply@your-domain>`. |

Check them with `bun run env:check`. In production the server refuses to start if a required
group is missing or invalid.

Local file: `.env` (dev environment keys, including the Neon dev branch). `bun run dev`, Bun
scripts, DB tests and E2E tests use `.env`.

## 2. Neon Managed Better Auth settings (Console → Settings → Better Auth)

1. **Application name:** `Yunis Nails`.
2. **Sign-up and sign-in with Email:** enabled (required for both email/password authentication
   and Email OTP), sign-up allowed, with password sign-in/sign-up enabled.
   New accounts are always *clients*; roles live in the app's `user_roles` table.
3. **Email OTP:** enabled (secondary passwordless option on `/entrar`). Neon defaults: 6-digit codes, **5-minute expiry**, single use, limited
   attempts (`TOO_MANY_ATTEMPTS`). The app UI does not hard-code the expiry.
4. **Social providers:** disable the shared Google provider (development-only; the app does not offer it).
5. **Trusted domains:** add the production origin (e.g. `https://citas.yunisnails.mx`). `localhost` is allowed for development.

The app only exposes these seven upstream endpoints through `/api/auth/*`: `sign-in/email`,
`sign-up/email`, `email-otp/send-verification-otp` (types `sign-in` and `forget-password` only),
`email-otp/reset-password`, `sign-in/email-otp`, `get-session`, and `sign-out`. Everything else
(social login, organizations, admin, link-based password reset, user updates) returns 404, and
unsupported OTP types (such as `email-verification`) return 400.
Before forwarding a code request, the proxy limits each normalized email address to **5 code
requests per 15 minutes** (shared across `sign-in` and `forget-password` via `auth_email_throttle`),
on top of Neon's per-IP rate limits.

### Optional: branded Spanish OTP emails via webhook

1. Deploy the app on a public HTTPS hostname.
2. Neon Console → Settings → Better Auth → Webhooks: enable, URL
   `https://<your-domain>/api/webhooks/neon-auth`, events: **`send.otp`** only, timeout 5–10 s.
3. Set `NUXT_RESEND_API_KEY` and `NUXT_EMAIL_FROM` (domain verified in Resend).

The endpoint verifies Neon's Ed25519 signature against the branch JWKS, rejects stale timestamps
(> 5 min), deduplicates retries by event id and returns 502 on delivery failure. Neon then
retries and finally reports the failure to the sign-in request, so the user sees an error.
Webhook URLs must be public HTTPS, so localhost can't receive them; development uses Neon's
default email.

## 3. Database migrations

```bash
bun run db:migrate   # applies server/db/migrations/*.sql in order; idempotent
```

- Each file runs in its own transaction and is recorded in `schema_migrations`. A Postgres
  advisory lock prevents concurrent runners.
- Run once per release **before** starting the new server.
- Add new migrations as `000N_description.sql`; never edit an applied file.
- The app never writes to `neon_auth`; Neon manages and upgrades that schema.

## 4. First administrator and recovery

There is no public way to obtain a staff role.

**First administrator** (only while no administrator exists):

1. The person creates an account and verifies their email at `/entrar` (using email and password
   or the secondary email-code option), which creates the account as a client.
2. An operator with the deployment's database credentials runs:
   ```bash
   bun run admin:bootstrap persona@ejemplo.com
   ```
   It refuses if any administrator already exists.

**Recovery** (e.g. every administrator lost access or was demoted by mistake):

```bash
bun run admin:recover persona@ejemplo.com
```

This grants administrator to an existing account whose email is verified (e.g. via provider
verification or by signing in once with an email code), without needing an administrator session.
Once promoted, the person can sign in with email and password or email OTP. Access to the command is
restricted by needing the deployment's `NUXT_DATABASE_URL`. Run it from a trusted operator
machine and keep a record of who ran it and when.

**Role management in the app:** `/panel/usuarios` (administrators only). Changes take effect
on the user's next request. The server rejects atomically any change that would leave no
administrator, even when changes run concurrently.

**Password assignment in the app:** From `/panel/usuarios`, administrators can click
**Asignar contraseña** to assign or replace a user's password (for example, to enable
email-and-password sign-in for an existing OTP-only account). Requests go through the
server-guarded endpoint `POST /api/admin/users/[id]/password` (never through the public
`/api/auth/admin/*` proxy, which stays `404`) and delegate hashing/storage to Neon Managed
Better Auth (`admin.setUserPassword`).

> **Neon Auth admin-role prerequisite:** Neon Managed Better Auth verifies its own `admin` role
> when `admin.setUserPassword` is called. In addition to holding `admin` in `public.user_roles`,
> the acting administrator MUST also have the `admin` role assigned in Neon Console
> (**Project → Branch → Auth → Users → set role to `admin`**). Without it, `POST /api/admin/users/[id]/password`
> returns `403` with a Spanish explanation.

Roles:

| Role | Access |
| --- | --- |
| Administrador | Everything: appointments, calendar, salon settings, designs, sales, users |
| Contador | Sales only |
| Cliente | Request appointments and see their own |

## 5. Salon settings (`/panel/ajustes`)

- **Timezone** (default `America/Monterrey`): every instant is stored in UTC and displayed in
  this timezone, never the browser's. DST-aware.
- **Currency** (default `MXN`): default for new sales. Amounts are stored as exact integer
  minor units.
- **Appointment duration** (default 60 min): length of client requests and the slot grid.
- **Booking horizon** (default 60 days): how far ahead clients may request.
- **Weekly hours:** one or more local intervals per weekday. A day without intervals is closed.
  The seed data has **no hours**, so set them before opening online booking.
- **Closures:** date/time ranges when the salon is closed.

Changing hours or adding closures **never** moves or cancels existing appointments. Confirmed
appointments that now fall outside hours stay confirmed until staff reschedule or cancel them.
Pending requests are revalidated when staff try to confirm them.

## 6. Design images

- Stored as **private** objects under `designs/` in `NUXT_BUCKET`. Metadata lives in Postgres.
- Uploads: administrators only. JPG, PNG or WebP (checked by file content), max 5 MB.
- Public images are served only through `/api/catalog/images/<id>`. Each request checks the
  design is currently published, and responses carry `Cache-Control: no-store`. Do not put a
  CDN cache in front of `/api/catalog/*` or `/catalogo`; their responses must stay uncached.
- `bun run storage:check` verifies the bucket denies anonymous reads.

### Image cleanup

A failed upload removes its object immediately, and a replaced image is deleted after the new
one is saved. If a deletion fails (e.g. a storage outage), the object becomes an orphan:

```bash
bun run storage:cleanup --dry-run   # list orphans older than 1 hour
bun run storage:cleanup             # delete them
```

Schedule it daily (cron or your platform's scheduled jobs).

## 7. Deployment

```bash
bun install --frozen-lockfile
bun run build                 # → .output/
bun run db:migrate            # against production NUXT_DATABASE_URL
node .output/server/index.mjs # PORT/HOST from the platform
```

- Serve over **HTTPS**: Neon Auth session cookies are `Secure` (`__Secure-` prefix).
- Add the public origin to Neon Auth trusted domains (section 2).
- Never deploy `.output-e2e/`. It is a test-only build with an identity-injection plugin.
- Health check: `GET /api/salon` (public, read-only).

## 8. Testing

| Command | What it covers | Needs |
| --- | --- | --- |
| `bun run test:unit` | Scheduling and DST, money parsing, image validation, webhook signatures | nothing |
| `bun run test:db` | Roles and last-admin concurrency, recovery, OTP throttle, scheduling rules and concurrent confirmations, sales audit, storage and publication | `.env` (dev branch). Each run uses a throwaway schema and removes its test users. |
| `bun run test:e2e` | HTTP authorization matrix, end-to-end flows, phone/tablet/desktop in both themes with axe WCAG 2.1 AA checks, deferred calendar loading | `.env`, Playwright Chromium (`bunx playwright install chromium`) |

E2E builds the app with `YUNIS_TEST_AUTH=1` into `.output-e2e/`. That build includes a plugin
that accepts a test identity cookie guarded by a per-run random secret, because the real email
OTP cannot be read by automated tests (Neon stores codes hashed). Real OTP sign-in is verified
manually (section 9).

## 9. Manual verification checklist (email/password & email OTP)

1. `/entrar` → **Crear cuenta** → register with a new email and a password of at least 8 characters
   → account is created as a `client` and session is established (or verification guidance is shown
   if verification is enforced).
2. "Cerrar sesión" signs you out, and `/mis-citas` then redirects to `/entrar`.
3. `/entrar` → **Iniciar sesión** → wrong password or unknown email shows the generic message
   `"Correo o contraseña incorrectos."` without creating a session; valid credentials sign you in.
4. `/entrar` → **Entrar con código por correo** → enter a real mailbox → the code arrives (Neon
   email, or the branded email if the webhook is configured).
5. A wrong code shows "El código no es válido…"; the correct code signs you in.
6. Submitting the same code again (e.g. a second browser) is rejected: codes are single use.
7. A code older than 5 minutes is rejected as expired.
8. **Admin password assignment:** Signed in as an administrator who also holds the `admin` role in
   Neon Auth, open `/panel/usuarios`, click **Asignar contraseña** for an existing OTP-only user,
   save a password (8–128 characters), confirm the success status message, sign out, and sign in as
   that user on `/entrar` with email and password (email OTP remains available).
9. **Self-service password reset:** On `/entrar` → **Iniciar sesión**, click **¿Olvidaste tu
   contraseña?**, submit a real mailbox, confirm the neutral Spanish notice appears, enter the
   received 6-digit code and a new password (8–128 characters) with confirmation, verify you return
   to sign-in with the email pre-filled and the success banner shown, confirm the old password is
   rejected and the new password signs you in, and confirm reusing the same reset code is rejected.

## 10. Known constraints

- **Calendar:** SVAR Vue Calendar 2.7.1 free edition (MIT). It has no timezone support, so the
  app converts UTC to salon wall-clock time itself; see `docs/calendar-preflight.md`. It loads
  client-side as a separate lazy chunk, with a server-rendered fallback and an accessible list
  view of upcoming appointments.
- **Auth toolkit:** `@neon/auth/server` is beta and pinned to `0.8.2`. Review its changelog
  before upgrading.
- **Payments:** sales are manual records only. No payment, card or bank data is processed or stored.
