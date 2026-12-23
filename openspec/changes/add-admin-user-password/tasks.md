# Tasks

## 1. Server endpoint and authorization tests

- [x] 1.1 Add a server helper in `server/lib/neon-auth.ts` to delegate password assignment to `getNeonAuth().admin.setUserPassword({ userId, newPassword })` with clean Spanish error mapping (`400` invalid input, `403` missing Neon Auth admin permission, `404` unknown user, `502`/`503` upstream failure) without logging or echoing passwords; verify `nuxt typecheck` passes.
- [x] 1.2 Implement `POST /api/admin/users/[id]/password` in `server/api/admin/users/[id]/password.post.ts` guarded by `requireRole(event, 'admin')`, `parseParam(event, 'id', z.uuid())`, `parseBody(event, BodySchema)` (`newPassword`: 8–128 chars), read-only existence check against `neon_auth."user"`, and `Cache-Control: no-store`, while keeping `/api/auth/admin/*` rejected with `404` in `server/api/auth/[...all].ts`; verify `nuxt typecheck` passes.
- [x] 1.3 Update `test/e2e/authz.spec.ts` to cover `POST /api/admin/users/[id]/password` (`401` anonymous, `403` client & accountant, `422` invalid password for admin, `404` unknown user for admin, and `Cache-Control: no-store`) and confirm `POST /api/auth/admin/set-user-password` remains `404` on the public proxy; verify by running `test/e2e/authz.spec.ts`.

## 2. Panel `/panel/usuarios` password dialog and UI tests

- [x] 2.1 Create `app/components/users/AssignPasswordDialog.vue` using `AppModalDialog` and `<script setup lang="ts">`, with **Nueva contraseña** (`minlength="8"`, `maxlength="128"`), **Confirmar contraseña**, accessible show/hide toggle, Spanish client validation (length and mismatch) with `aria-invalid`/`aria-describedby` and `role="alert"`, loading state, automatic input clearing on close or success, and typed `assigned` emit; verify `nuxt typecheck` passes.
- [x] 2.2 Wire the **"Asignar contraseña"** row action button and `UsersAssignPasswordDialog` into `app/pages/panel/usuarios.vue` with a page-level Spanish success `role="status"` alert; verify `nuxt typecheck` passes.
- [x] 2.3 Add Playwright UI + axe-core coverage for `/panel/usuarios` verifying opening the dialog for a user, Spanish validation errors for short and mismatched passwords, show/hide toggle, and field clearing when closing/reopening the dialog; verify by running the new Playwright spec and `test/e2e/responsive.spec.ts`.

## 3. Operations guide and full integration verification

- [x] 3.1 Update `docs/operations.md` to document the Neon Console `admin`-role prerequisite for `admin.setUserPassword` and add a manual smoke-test step (assign password to an OTP-only user in `/panel/usuarios` → sign in with email and password on `/entrar`); verify the documentation accurately reflects the implemented endpoint and UI.
- [x] 3.2 Run full verification (`typecheck`, `test:unit`, `test:db`, `build:e2e`, and `test:e2e`) and confirm all checks pass.

## Workflow follow-up

- Manually verify assigning a password to an OTP-only user in `/panel/usuarios` (as an admin who also has the `admin` role in Neon Auth) and signing in with email and password on `/entrar`.
- Archive the change once review requirements are satisfied.
