# Yunis Nails — panel y catálogo

Nuxt 4 app for the Yunis Nails salon: appointments, manual sales, a public design catalog and
email/password and email-OTP accounts. UI copy is Spanish; this README is for operators and developers.

## Stack

- Nuxt 4 (SSR) + Tailwind CSS 4 + daisyUI 5, Montserrat (Nuxt Fonts), Lucide (Nuxt Icon)
- Neon Postgres (`pg`), SQL migrations in `server/db/migrations`
- Neon Managed Better Auth (email/password primary, email OTP secondary) through a same-origin proxy at `/api/auth/*`
- Neon Object Storage (S3-compatible, private bucket) for design images
- SVAR Vue Calendar 2.7.1 (MIT) for the staff calendar — see `docs/calendar-preflight.md`

## Requirements

- Bun ≥ 1.4 and Node ≥ 22.12 (the production server runs on Node)
- A Neon project in a region with Managed Better Auth and Object Storage (e.g. `aws-us-east-2`)

## Local setup

```bash
bun install
cp .env.example .env      # or `neon env pull`, then add NUXT_AUTH_COOKIE_SECRET
bun run env:check         # validates provider variables
bun run db:migrate        # applies server/db/migrations/*.sql (idempotent, advisory-locked)
bun run dev               # http://localhost:3000
```

`bun run env:check` and server start-up report every missing or invalid variable. In production
the server refuses to start with incomplete configuration; nothing is simulated.

## Deployment (summary)

1. Set the variables from `.env.example` on the host (never commit `.env`).
2. `bun install --frozen-lockfile && bun run build`
3. `bun run db:migrate` against the production database (once per release, before start).
4. Start `node .output/server/index.mjs` behind HTTPS and add the public origin to Neon Auth
   trusted domains.

Full operations guide (Neon Auth settings, OTP email webhook, first admin, recovery, salon
settings, image cleanup): [`docs/operations.md`](docs/operations.md).
