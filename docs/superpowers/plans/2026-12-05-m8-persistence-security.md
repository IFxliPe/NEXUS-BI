# M8 Persistence and Security Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the app stateless, document that decision with retention rules, and harden configuration, headers and request rate.

**Architecture:** Pure-ASGI middlewares in `app/core/security.py` (headers, rate limit) registered by `create_app`; a production validator in `Settings`; Next.js `headers()` in `next.config.ts`; `docs/SECURITY.md`.

**Tech Stack:** FastAPI/Starlette, pydantic-settings, pytest; Next.js 16.

**Spec:** `docs/superpowers/specs/2026-12-05-m8-persistence-security-design.md`

## Global Constraints

- No new runtime dependency (backend or frontend). `pip-audit` may run via a throwaway install outside requirements.
- Error format stays `{"error":{code,message,details}}`.
- Backend commands: `backend\.venv\Scripts\python.exe -m pytest` from `backend/`. Frontend: `npm.cmd`, vitest from PowerShell.
- Read `frontend/AGENTS.md` before touching `next.config.ts`.

## Review Focus

- Error responses (404, 413, 422, 500) must carry the security headers too, not only 200s.
- CORS preflight (OPTIONS) must not count against the rate limit or break.
- `/health` must never be rate limited (status pill polls it).
- Theme BOOT_SCRIPT and Next inline scripts must still run under the CSP (no flash, no console CSP errors).
- `NEXT_PUBLIC_API_BASE_URL` origin must be allowed by `connect-src`, or uploads break.

---

### Task 1: Backend security headers

**Files:** Create `backend/app/core/security.py`; modify `backend/app/main.py`; test `backend/tests/test_security.py`.

**Interfaces:** Produces `class SecurityHeadersMiddleware` (pure ASGI, `__init__(self, app)`), constant `SECURITY_HEADERS: dict[str, str]`.

- [ ] Test `test_headers_on_success` (GET `/api/v1/health`): `x-content-type-options == "nosniff"`, `referrer-policy == "no-referrer"`, `x-frame-options == "DENY"`, `content-security-policy == "default-src 'none'; frame-ancestors 'none'"`.
- [ ] Test `test_headers_on_error`: GET `/api/v1/nope` -> 404 with the same headers.
- [ ] Test `test_datasets_no_store`: POST `/api/v1/datasets/validate` without file -> `cache-control == "no-store"`; health has no `no-store` requirement.
- [ ] Run, expect FAIL. Implement: wrap `send`, add headers on `http.response.start` unless already present; add `Cache-Control: no-store` when path starts with `{api_prefix}/datasets`. Register as outermost middleware (added last).
- [ ] Run full pytest, expect PASS. Commit `feat(security): add security headers to every API answer`.

### Task 2: Rate limit on dataset routes

**Files:** Modify `backend/app/core/security.py`, `backend/app/core/config.py`, `backend/app/main.py`; test `backend/tests/test_security.py`.

**Interfaces:** `Settings.rate_limit_per_minute: int = Field(default=30, ge=0)` (env `NEXUS_RATE_LIMIT_PER_MINUTE`, 0 disables). `class RateLimitMiddleware(app, *, limit: int, path_prefix: str, window_seconds: int = 60, clock: Callable[[], float] = time.monotonic)`.

- [ ] Tests with `rate_limit_per_minute=2`: third POST to `/datasets/validate` -> 429, `error.code == "too_many_requests"`, `retry-after` header is a positive integer string, security headers present; `/health` called 5 times -> all 200; OPTIONS preflight not counted; limit 0 -> never 429; window reset via injected clock.
- [ ] Run, expect FAIL. Implement fixed window per `scope["client"][0]` (fallback `"unknown"`), dict of `(window_start, count)`, prune stale keys when dict exceeds 10 000 entries. 429 body built with the existing error schema. Only `http` scope, method != OPTIONS, path prefix `{api_prefix}/datasets`. Order: headers middleware outermost, then rate limit, then CORS.
- [ ] Conftest default settings: keep tests unaffected (set limit 0 in the `settings` fixture).
- [ ] Run full pytest PASS. Commit `feat(security): limit dataset requests per client`.

### Task 3: Production configuration guard

**Files:** Modify `backend/app/core/config.py`; test `backend/tests/test_config.py`.

- [ ] Tests: `Settings(environment="production", cors_origins=["http://example.com"])` raises `ValidationError` mentioning `https`; same with `http://localhost:3000` raises; `https://nexus.example.com` OK; development keeps accepting `http://localhost:3000`.
- [ ] Implement `model_validator(mode="after")`. Run PASS. Commit `feat(config): refuse insecure origins in production`.

### Task 4: Frontend security headers

**Files:** Modify `frontend/next.config.ts`; create `frontend/src/lib/securityHeaders.ts` + `frontend/src/lib/securityHeaders.test.ts`.

**Interfaces:** `buildSecurityHeaders(apiBaseUrl: string, isDev: boolean): { key: string; value: string }[]`.

- [ ] Vitest: includes `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`; CSP contains `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `connect-src 'self' http://localhost:8000` for that base URL; with `isDev` script-src contains `'unsafe-eval'`, without it does not. Malformed URL -> connect-src `'self'` only.
- [ ] Implement. CSP: `default-src 'self'; script-src 'self' 'unsafe-inline'[ 'unsafe-eval' dev]; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://d2ol7oe51mr4n9.cloudfront.net; media-src 'self' https://d2ol7oe51mr4n9.cloudfront.net; font-src 'self'; connect-src 'self' <api origin>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. `'unsafe-inline'` scripts: needed for theme BOOT_SCRIPT and Next inline data without nonces (nonce CSP is a non-goal). Wire into `next.config.ts` `async headers()` for `/:path*`.
- [ ] vitest, tsc, lint, build clean. Browser check landing + /upload (theme no flash, upload+dashboard work, zero CSP console errors). Commit `feat(security): send security headers from the web app`.

### Task 5: Security review and docs

**Files:** Create `docs/SECURITY.md`; modify `NEXUS_BI_ROADMAP.md` (M8 done line), `CLAUDE.md` status.

- [ ] Run `npm.cmd audit --omit=dev` and `pip-audit -r requirements.txt` (temporary venv tool). Fix or record each finding.
- [ ] security-audit skill, focused review of `backend/app` and the frontend upload/API path. Fix confirmed findings with tests.
- [ ] Write `docs/SECURITY.md`: persistence decision, data handling/retention (in memory, Starlette temp file >1 MB deleted on form close, no logging of CSV content), when to revisit (auth + retention + deletion before any storage), controls list (limits, CORS, headers, rate limit, prod guard, formula-injection escaping), known limits (per-process limiter, `'unsafe-inline'` CSP), audit results.
- [ ] Full pytest + vitest + tsc + lint + build. Commit `docs: add security notes and close M8`.
