# SASSYGAME

Questions, games and guided scenarios for couples. 18+. An installable web app (PWA) in Estonian, English and Russian.

The app lives in [`app/`](app): Next.js 16, React 19, Postgres (Drizzle ORM), Resend e-mail, Cloudflare R2 media, Montonio payments, hosted on Vercel.

## Run locally

Needs Node 22 and Docker.

```sh
cd app
npm install
npm run db:up        # Postgres 17 in Docker on localhost:5436
npm run db:migrate
npm run db:seed      # demo packs, posts and pages (placeholder texts)
npm run dev          # http://localhost:3100
```

Without `RESEND_API_KEY` the sign-in code is shown on screen (development only). Put `ADMIN_EMAILS=you@example.com` in `app/.env.local` to open `/admin`.

## Checks

```sh
npm run typecheck
npm run lint
npm test
```

Environment variables are listed and explained in [`app/.env.example`](app/.env.example).
