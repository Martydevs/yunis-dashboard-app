# Tasks

## 0. Preflight

- [ ] 0.1 Before appointment implementation, record the selected SVAR Vue Calendar package, version and license suitability for the intended deployment; verify it renders client-side in a minimal Nuxt production build with SSR enabled. Resolve incompatibilities before proceeding.

## 1. Foundation

- [ ] 1.1 Configure Neon Postgres connectivity, migrations, environment validation, and local/deployment setup documentation.
- [ ] 1.2 Create schemas and constraints for users, roles, sessions, salon settings, appointments, sales/audit records, and catalog metadata.
- [ ] 1.3 Configure Montserrat, Lucide, daisyUI light/dark themes and persistent theme selection; build accessible mobile-first public and staff layouts.

## 2. Identity and access

- [ ] 2.1 Implement email OTP delivery, expiry, single-use verification, abuse limits, secure sessions, sign-out and failure states.
- [ ] 2.2 Implement initial administrator bootstrap, a deployment-operator recovery command, role management with atomic last-administrator protection, and server-side authorization for administrators, accountants and clients.
- [ ] 2.3 Build accessible authentication and role-management interfaces with role-aware navigation.

## 3. Appointments

- [ ] 3.1 Implement salon hours, timezone, duration and closures configuration, availability calculation, and validated client request endpoints.
- [ ] 3.2 Implement staff appointment operations with transactional hours and closure checks for confirmation, confirmed creation and rescheduling, plus database-enforced non-overlap. Keep confirmed appointments unchanged when salon settings change.
- [ ] 3.3 Integrate the preflight-verified calendar with persisted staff operations and loading/error states.
- [ ] 3.4 Build public booking and client appointment-status views with authentication and pending-confirmation behavior.

## 4. Sales

- [ ] 4.1 Implement authorized manual sales creation, filtering, editing and voiding with exact amounts and actor/time audit history.
- [ ] 4.2 Build responsive sales entry, history, correction and voiding workflows for administrators and accountants.

## 5. Catalog

- [ ] 5.1 Integrate durable private object storage, validated administrator uploads, cleanup on failure, and publication-checked image delivery. Prevent caching of public catalog and image responses.
- [ ] 5.2 Implement administrator design creation, editing and publish/unpublish workflows.
- [ ] 5.3 Implement server-rendered public catalog, pagination, image descriptions, empty/error states and booking entry point.

## 6. Verification and operations

- [ ] 6.1 Test OTP expiry/reuse/rate limits, account isolation, role changes, unauthorized server access, concurrent attempts to demote the last administrators, and operator recovery.
- [ ] 6.2 Test timezone and daylight-saving availability, concurrent booking conflicts, cancellation, unavailable staff scheduling operations, and the effects of changed hours or closures on pending and confirmed appointments.
- [ ] 6.3 Test sales rounding and audit history, upload validation, draft privacy, and immediate denial at the same previously accessible image URL after unpublishing.
- [ ] 6.4 Verify end-to-end flows and accessibility on phone, tablet and desktop in both themes; verify production build and deferred calendar loading.
- [ ] 6.5 Document required provider credentials, first-admin bootstrap and operator recovery, migrations, salon settings, image cleanup and deployment.
