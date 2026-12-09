# Proposal

## Why

Yunis Nails needs a single place to manage appointments, manual sales, and its nail-design portfolio, while allowing new clients to discover work and request appointments online. The existing project is a Nuxt starter without these business workflows.

## What Changes

- Add a responsive, pink-led dashboard and public catalog with light and dark themes.
- Provide email OTP authentication, client accounts, and server-enforced administrator and accountant permissions.
- Manage appointments in an SVAR Vue Calendar; let authenticated clients request a time for administrator confirmation.
- Record and review sales manually, without payment processing or banking integration.
- Let administrators upload, edit, publish, and unpublish nail designs for a public, account-free catalog.
- Persist application data in Neon Postgres, with external email delivery and durable image storage configured for deployment.

## Capabilities

### New Capabilities

- `identity-access`: Email OTP sessions, client identity, and administrator/accountant authorization.
- `appointments`: Calendar management, availability, and client appointment requests.
- `sales`: Manual sales registration and history.
- `design-catalog`: Design management, image uploads, and public catalog.
- `app-experience`: Responsive navigation, visual identity, themes, and accessibility.

### Modified Capabilities

None.

## Impact

The starter will gain Nuxt pages, server routes, persistent schema and migrations, integrations for Neon, OTP email and image storage, SVAR Calendar, and deployment configuration. Tailwind, daisyUI, Nuxt Fonts and Nuxt Icon are already dependencies; font configuration currently uses Open Sans and Geist Mono. Real operation requires Neon credentials and configured email and object-storage providers.
