# SimpleChat Lite v1.0.0

A lightweight browser chat app for classmates, built with React, TypeScript, Vite, Tailwind CSS, Cloudflare Workers, and Cloudflare D1.

## Cloudflare D1 & Dashboard setup

All configuration, D1 database creation, and secrets are managed in the Cloudflare Dashboard:

1. Create a Cloudflare D1 database named `simplechat-lite` in the Cloudflare Dashboard and run [`schema.sql`](./schema.sql) against it to create the `users`, `sessions`, and `messages` tables.
2. Bind the D1 database to the `simplechat-lite` Worker as `DB` (matching [`wrangler.jsonc`](./wrangler.jsonc)).
3. Add the `PASSWORD_PEPPER` secret in the Worker's **Settings → Variables and Secrets** in the Cloudflare Dashboard.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.dev.vars.example` to `.dev.vars` and set `PASSWORD_PEPPER`. Keep `.dev.vars` private.
3. Run `npm run build` to type-check and build `dist/`, then run `npx wrangler dev` to test the Worker and static assets locally (or `npm run dev` for Vite frontend development).

## Architecture & Auth

- **Username + password only**: Usernames are normalized to trimmed lowercase (`YangQi` and `yangqi` resolve to the same account) and must be 3–20 characters (`a-z`, `0-9`, `_`).
- **Password hashing**: Uses the Web Crypto API (`PBKDF2` with SHA-256, 100,000 iterations, a random per-user 16-byte salt, and `PASSWORD_PEPPER`) with constant-time hash verification.
- **Sessions**: Sign-up and sign-in issue a random session token stored as a SHA-256 hash in D1 `sessions` and sent to the browser in an `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` on HTTPS).
- **API routes**:
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `POST /api/auth/logout`
  - `GET /api/auth/me`
  - `GET /api/messages` and `POST /api/messages` (session-protected; `sender_username` is derived from the authenticated session)
