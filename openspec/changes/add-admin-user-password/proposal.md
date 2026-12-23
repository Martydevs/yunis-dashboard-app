# Proposal

## Why

Existing accounts created via email OTP do not have a password configured, and users who lose track of their password currently have no self-service reset flow on `/entrar`. Allowing administrators to assign or replace a user's password directly from `/panel/usuarios` enables OTP-only accounts and staff/client accounts to sign in with email and password while keeping credential storage inside Neon Managed Better Auth and enforcing strict server-side authorization.

## What Changes

- Add an administrator-only server endpoint `POST /api/admin/users/[id]/password` (`server/api/admin/users/[id]/password.post.ts`) guarded by `requireRole(event, 'admin')`, UUID path validation, and Zod body validation (`newPassword`, 8–128 characters).
- Delegate password hashing and credential storage server-side to Neon Managed Better Auth via `getNeonAuth().admin.setUserPassword({ userId, newPassword })`, without writing to `neon_auth` tables directly or storing password material in `public` tables.
- Enforce `Cache-Control: no-store`, never log or echo passwords, and return clean Spanish error messages for validation errors, missing permissions (including missing Neon Auth admin role), unknown users, and upstream outages.
- Keep the public `/api/auth/*` proxy boundary unchanged so `/api/auth/admin/*` (including `/api/auth/admin/set-user-password`) continues returning `404`.
- Add a focused modal component `app/components/users/AssignPasswordDialog.vue` built on `AppModalDialog` with accessible Spanish labels, show/hide password toggle, length and confirmation mismatch validation, loading state, and automatic input clearing on close or success.
- Add an **"Asignar contraseña"** row action in `app/pages/panel/usuarios.vue` that opens the modal for the selected user and reports success via a status alert.
- Expand E2E tests (`test/e2e/authz.spec.ts` and `/panel/usuarios` UI/a11y tests) and update `docs/operations.md` with the Neon Console admin-role prerequisite and manual smoke-test checklist.

### Out of Scope / Assumptions

- **Self-service password reset (`forget-password` / `email-otp/reset-password`)**: Remains out of scope; `/api/auth/*` allowlist is unchanged.
- **Exposing `/api/auth/admin/*` on the public auth proxy**: Explicitly excluded; all admin password updates go through the app's role-checked `/api/admin/users/[id]/password` endpoint.
- **Direct writes to `neon_auth` tables**: Forbidden; Neon Managed Better Auth owns password hashing and storage.
- **Neon Auth Admin prerequisite**: Neon Managed Better Auth verifies that the acting session holds the `admin` role in Neon Auth when calling `admin.setUserPassword`. The acting administrator must therefore hold `admin` both in `public.user_roles` and in Neon Auth (documented in `docs/operations.md` and surfaced with a clear Spanish `403` error if missing).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `identity-access`: Add administrator password assignment so administrators can assign or replace a user's password from `/panel/usuarios` with server-enforced authorization, client and server validation, and no credential leakage.

## Impact

- **Server API & Auth helper**: New `server/api/admin/users/[id]/password.post.ts` and server helper in `server/lib/neon-auth.ts` (keeping `server/api/auth/[...all].ts` unchanged).
- **Panel UI**: New `app/components/users/AssignPasswordDialog.vue` and updated `app/pages/panel/usuarios.vue`.
- **Tests**: Updated `test/e2e/authz.spec.ts` and new Playwright UI + axe-core coverage for `/panel/usuarios` password assignment dialog.
- **Documentation**: Updated `docs/operations.md` with Neon Console admin-role prerequisite and manual verification step.
- **Dependencies / DB**: No new dependencies and no database migrations required.
