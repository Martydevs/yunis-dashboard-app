# Design

## Context

Yunis Nails uses Neon Managed Better Auth (`@neon/auth/server` on the server and `better-auth/vue` on the client) for user credentials and sessions (`neon_auth` schema), while application roles (`admin`, `accountant`, `client`) are stored in `public.user_roles` and enforced on every server request via `requireRole()` in `server/utils/authz.ts`.

The same-origin auth proxy at `server/api/auth/[...all].ts` strictly allowlists six public/session endpoints (`sign-in/email`, `sign-up/email`, `email-otp/send-verification-otp`, `sign-in/email-otp`, `get-session`, `sign-out`) and returns `404` for everything else, including `/api/auth/admin/*`. User management lives at `app/pages/panel/usuarios.vue` backed by `GET /api/admin/users` and `PATCH /api/admin/users/[id]/role`. See [proposal.md](proposal.md) for motivation and scope.

## Goals / Non-Goals

**Goals:**
- Provide a dedicated admin-only Nitro endpoint `POST /api/admin/users/[id]/password` that enforces Yunis's database-backed `admin` role and delegates password hashing/storage to Neon Managed Better Auth.
- Keep `/api/auth/admin/*` completely closed on the public auth proxy (`404`).
- Add a focused, accessible modal component (`app/components/users/AssignPasswordDialog.vue`) wired into `app/pages/panel/usuarios.vue` without turning the page into a monolithic form.
- Ensure passwords are never logged, cached (`Cache-Control: no-store`), echoed in API responses, or retained in component state after close/success.

**Non-Goals:**
- Exposing Better Auth's `/api/auth/admin/*` routes directly to the browser.
- Adding self-service forgot-password or reset-password flows on `/entrar`.
- Writing to `neon_auth` tables directly via SQL or duplicating password hashes in `public`.

## Decisions

### 1. Dedicated Nitro endpoint `POST /api/admin/users/[id]/password` instead of opening `/api/auth/admin/*`
Implement `server/api/admin/users/[id]/password.post.ts` and a focused helper in `server/lib/neon-auth.ts` that calls `getNeonAuth().admin.setUserPassword({ userId: id, newPassword })`.

- Set `Cache-Control: no-store` at the start of the handler so both success and error responses are never cached.
- Enforce `await requireRole(event, 'admin')` first so anonymous (`401`) and non-admin (`403`) callers are rejected before parsing parameters/body or touching the database or Neon Auth.
- Validate the route parameter with `parseParam(event, 'id', z.uuid())` (`404` on non-UUID) and body with `parseBody(event, BodySchema)` (`newPassword`: string, `8–128` chars), which follows the codebase's existing `parseBody` contract (`422` with Spanish `fields` errors on invalid input).
- Check that the target user exists in `neon_auth."user"` (read-only query, matching `server/lib/roles.ts`) so non-existent UUIDs cleanly return `404` (`El usuario no existe.`).
- Delegate credential hashing and storage to `getNeonAuth().admin.setUserPassword({ userId: id, newPassword })` and map provider errors cleanly to Spanish HTTP responses (`400` invalid input, `403` missing Neon Auth admin role / unauthorized upstream session, `404` unknown user, `502`/`503` upstream failure) without logging or echoing `newPassword`.
- Return `{ ok: true }` on success.

**Why:** Reuses Yunis's authoritative `requireRole(event, 'admin')` guard, keeps `/api/auth/admin/*` closed at `404`, and relies on Neon Managed Better Auth for hashing and storage.  
**Alternatives considered:**
- Forwarding `/api/auth/admin/set-user-password` through `server/api/auth/[...all].ts` — rejected because it would bypass `public.user_roles` enforcement and expose Better Auth's admin surface directly.
- Writing password hashes directly into `neon_auth.account` — rejected because the app must never write to `neon_auth` and must not duplicate Better Auth's hashing format.

### 2. Separate `AssignPasswordDialog.vue` component using `AppModalDialog`
Create `app/components/users/AssignPasswordDialog.vue` with explicit typed props (`user: { id: string, email: string } | null`, `busy` handled internally or via props/emits — specifically, keeping the API call inside the dialog or emitting `assigned` on success keeps `usuarios.vue` thin and focused).

Component map:
- `app/components/users/AssignPasswordDialog.vue`: Single responsibility — renders the password-assignment modal for a selected user, manages form fields (`newPassword`, `confirmPassword`, `showPasswords`), runs Spanish client validation (`8–128` chars and match), submits `POST /api/admin/users/:id/password`, clears all password state on close/user change/success, and emits `assigned(email)` on success.
- `app/pages/panel/usuarios.vue`: Composition surface — displays the users table, adds an **"Asignar contraseña"** action column/button per row, tracks `passwordTarget` + `passwordDialogOpen`, and renders the page-level success `role="status"` alert when `AssignPasswordDialog` emits `assigned`.

**Why:** Follows Vue 3 `<script setup lang="ts">` and component-boundary guidelines (keeping `usuarios.vue` focused and clean) and reuses the native `<dialog>` accessibility guarantees of `AppModalDialog` (focus trap, Esc close, inert backdrop).  
**Alternative considered:** Inlining password inputs or modal markup inside `usuarios.vue` — rejected to keep the route view clean and ensure sensitive input state is cleanly isolated and reset.

### 3. Validation, Accessibility, and Copy
- Password constraints match `PasswordForm.vue` and `server/api/auth/[...all].ts`: `8` to `128` characters.
- Modal fields: **Nueva contraseña** (`autocomplete="new-password"`, `minlength="8"`, `maxlength="128"`) and **Confirmar contraseña** (`autocomplete="new-password"`), plus a show/hide toggle button with accessible label (`Mostrar contraseñas` / `Ocultar contraseñas` and `aria-pressed`).
- Use `novalidate` on the form with explicit Spanish validation (`La contraseña debe tener al menos 8 caracteres.`, `La contraseña no puede superar 128 caracteres.`, `Las contraseñas no coinciden.`), `aria-invalid`, `aria-describedby`, focus on the first invalid field, and a `role="alert"` error container.
- Clear `newPassword`, `confirmPassword`, `showPasswords`, and errors whenever the dialog closes, changes target user, or completes successfully.

## Risks / Trade-offs

- **Risk:** An administrator in `public.user_roles` might not have the `admin` role assigned in Neon Managed Better Auth, causing `admin.setUserPassword` to return `403`/`401` upstream → **Mitigation:** Map upstream `401`/`403` / `FORBIDDEN` / `UNAUTHORIZED` errors to a clear Spanish `403` message explaining that the administrator account also needs the `admin` role in Neon Auth, and document the prerequisite in `docs/operations.md`.
- **Risk:** In `YUNIS_TEST_AUTH=1` E2E runs, test admins authenticate via the test cookie rather than a real Neon Auth session cookie → **Mitigation:** Automated E2E tests cover server authorization (`401` anonymous, `403` client & accountant), validation (`422` invalid password for admin), unknown user (`404`), public proxy isolation (`/api/auth/admin/set-user-password` returns `404`), and full `/panel/usuarios` dialog UI + axe-core checks, while real Neon Auth password assignment + `/entrar` sign-in is documented as a manual smoke test in `docs/operations.md`.
- **Risk:** Adding a new column to the `/panel/usuarios` table could affect narrow mobile viewports → **Mitigation:** Use concise button styling (`btn btn-sm btn-ghost` / responsive layout inside the existing `overflow-x-auto` wrapper) and verify across phone/tablet/desktop viewports and both themes with Playwright + axe-core.

## Migration Plan

1. Ensure acting administrators have the `admin` role in Neon Console → Branch → Auth → Users (in addition to `public.user_roles`).
2. Deploy updated server and frontend bundle (no database migration needed).
3. Run the manual smoke test in `docs/operations.md` (assign password to an OTP-only user on `/panel/usuarios` → sign in with email and password on `/entrar`).
4. **Rollback:** Revert the commit to remove the endpoint and modal button; existing credentials stored in Neon Auth are unaffected.
