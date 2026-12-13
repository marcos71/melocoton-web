# melocoton-web

Progressive web app for Melocotón, a management app for a ceramics workshop. It is a client of [`melocoton-api`](../melocoton-api) and shares nothing with it but the HTTP contract.

Design documents and the development plan live in `../docs/` (in Spanish). Code naming follows `../docs/glosario_en.md`; everything a person reads in the app is in Spanish.

## Stack

React · TypeScript (strict) · Vite · React Router · TanStack Query · vite-plugin-pwa · react-hook-form with zod · CSS Modules. Tests with Vitest, Testing Library and jsdom.

## Requirements

- Node 26 and npm
- `melocoton-api` running on http://localhost:8080 to see real data (tests do not need it)

## Setup

1. `npm install`
2. Optionally copy `.env.example` to `.env.local` (or `.env.development.local`) to point `npm run dev` to another API. `VITE_API_URL` defaults to `http://localhost:8080`. No secrets live in this project.

Production builds (`npm run build`) ignore env files: they read `VITE_API_URL` from the process environment and fail if it is missing, is not `https`, points to localhost, an IP or a `.local` host, or has a path or trailing slash (RNF-06, RNF-23).

## Commands

```
npm run dev          # start the app on http://localhost:5173
npm run build        # type-check and build the PWA into dist/ (production: needs VITE_API_URL in the environment)
npm run build:check  # same build with a placeholder API URL, to verify it locally
npm run preview      # serve the existing dist/ on http://localhost:4173 (build first; needs no env var)
npm run typecheck    # TypeScript only
npm run lint         # ESLint
npm test             # Vitest, once
npm run test:watch   # Vitest, watching
npm run gen:api      # regenerate src/api/schema.d.ts from ../melocoton-api/openapi/openapi.json
npm run gen:api:local  # same, from a running API (http://localhost:8080/v3/api-docs)
npm run gen:icons    # regenerate the placeholder icons in public/icons
```

## API types

The API contract is `melocoton-api/openapi/openapi.json`. `npm run gen:api` turns it into TypeScript types with openapi-typescript (`src/api/schema.d.ts`, committed). Never write by hand a type that is already in the contract: regenerate after the API changes and commit the diff.

Requests go through `openapi-fetch`, typed with those paths (`src/api/client.ts`). `callApi` (`src/api/errors.ts`) turns every failure into an `ApiError` with `status`, `code` (English, for the code) and `message` (Spanish, for the person): the API's `{ "error": { "code", "message" } }` body, a network failure (`network_error`) or an unexpected response (`unexpected_response`).

## Conventions

- Reads are retried once; actions (mutations) are never retried on their own (`src/app/queryClient.ts`).
- Plain text only: no `dangerouslySetInnerHTML` and no Markdown renderers (RNF-24). ESLint rejects both.
- Nothing is written to the console (`no-console` in ESLint) and the build has no source maps (RNF-23).
- When the API is asleep (free hosting plan), calls wait for a wake-up ping and a notice explains the wait (`src/api/wake.ts`).

## Deploy (Render static site)

`render.yaml` is the Blueprint: one static site that runs `npm ci && npm run build` and publishes `dist/`. `schema.d.ts` is committed, so the build never runs `gen:api`.

- Set `VITE_API_URL` in the Render dashboard to the API origin: `https`, no trailing slash (for example `https://melocoton-api.onrender.com`).
- The API's `CORS_ALLOWED_ORIGIN` must equal the static site's URL.
- The Content-Security-Policy lives in a `<meta>` tag generated at build time from `VITE_API_URL` (`config/csp.ts`), so changing the API URL means rebuilding.
- `render.yaml` also sets the headers: `frame-ancestors 'none'`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer` (set-password links carry a token), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Strict-Transport-Security`, `Cache-Control: no-cache` on everything and `immutable` on `/assets/*`. A rewrite sends every other path to `/index.html`.

After the first deploy:

```
curl -I https://<site>/                 # 200, Cache-Control: no-cache, security headers
curl -I https://<site>/students/1       # 200 serving index.html, no-cache
curl -I https://<site>/sw.js            # no-cache
curl -I https://<site>/assets/<file>.js # Cache-Control: public, max-age=31536000, immutable
```

Then open the app on a phone and check that the browser console has no CSP errors. If the assets come back `no-cache`, it is only a performance issue.
