# M8 — Persistence and Security (design)

Date: 2026-12-05. Status: approved by the owner.

## Intent

Roadmap M8: "Evaluate PostgreSQL where persistence is justified; authentication and
authorisation before any private data is stored; retention and deletion rules; secure
configuration; security review."

## Findings

- The backend is stateless. `validate`, `analyze` and `export` read the CSV, compute, answer,
  and keep nothing. Starlette spools uploads over 1 MB to a temporary file that is deleted when
  the form closes.
- No feature needs stored data today (no saved analyses, no sharing, no history).
- Adding PostgreSQL and login needs an external service and credentials (a stopping point in
  the project rules) and would create a privacy liability with no user benefit.

## Approaches

1. **Stay stateless, record the decision, harden what exists (chosen).** Zero new services, no
   private data at rest, so authentication has nothing to protect yet.
2. PostgreSQL + auth now (e.g. Supabase). Rejected: credentials and an external service, and
   no feature uses it. Revisit when "saved analyses" or sharing is planned.
3. Local SQLite for analysis history. Rejected: stores user data without auth, the exact thing
   M8 forbids.

## Design

1. **Decision record** `docs/SECURITY.md`: why no persistence, data handling and retention
   (nothing stored, temp file lifetime, logs carry no CSV content), what triggers revisiting
   (persistence => auth + retention + deletion first), threat model, controls list.
2. **Backend security headers** (middleware, every response): `X-Content-Type-Options: nosniff`,
   `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
   `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` (JSON API),
   `Cache-Control: no-store` on `/datasets/*` answers.
3. **Production config guard**: with `environment=production`, startup fails if any CORS origin
   is plain `http://` (except localhost is also refused in production).
4. **Rate limit** on `/datasets/*`: fixed window per client IP, in memory, configurable
   (`NEXUS_RATE_LIMIT_PER_MINUTE`, default 30; 0 disables). Answer 429 in the standard error
   format with `Retry-After`. Note: per process; a proxy-aware or shared limiter is M10 work.
5. **Frontend headers** in `next.config.ts` `headers()`: `X-Content-Type-Options`,
   `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
   `Permissions-Policy` (camera, microphone, geolocation off), and a CSP compatible with
   Next.js inline boot scripts (theme BOOT_SCRIPT) — `frame-ancestors 'none'`, `object-src
   'none'`, `base-uri 'self'`, `form-action 'self'`, `connect-src` limited to self + API URL.
6. **Security review**: security-audit skill over the backend and the frontend upload path,
   `pip-audit` and `npm audit`. Fix findings with tests.

## Non-goals

Login, database, accounts, deployment, nonce-based CSP, distributed rate limiting.

## Left to the builder

Exact CSP script policy (must keep the theme boot script working), header test layout.
