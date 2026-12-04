# NEXUS BI — Architecture

> Describes what exists today. Planned parts are marked **Planned**. See `NEXUS_BI_ROADMAP.md` for the plan.
> Last verified: 2026-11-30.

## Overview

A modular monolith with two applications in one repository.

```text
Browser
  |
  v
frontend/   Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
  |
  |  HTTP (Planned: the frontend does not call the backend yet)
  v
backend/    FastAPI, Pydantic (Python 3.15 virtual environment in backend/.venv)
```

| Part | State |
|---|---|
| Frontend | Home page (hero with the Intelligence Sphere, its time ring and three Planned cards; planned capabilities section), `/design` reference page. |
| Backend | One endpoint: `GET /api/v1/health`. Settings from environment, narrow CORS, consistent error format, `pytest` tests. |
| Database | **Planned.** None is needed yet. |
| Automated tests | Backend: `pytest` (settings, health, CORS, errors). Frontend: **Planned.** |
| CI | **Planned.** |

## Frontend structure

```text
frontend/src/
├── app/
│   ├── layout.tsx          fonts (Anybody, Geist), metadata, skip link
│   ├── globals.css         design tokens and base styles (Tailwind 4 @theme)
│   ├── page.tsx            home page: hero and planned capabilities
│   ├── design/page.tsx     reference page: colours, type, spacing, spheres
│   └── lab/                development-only tools (404 in production builds)
└── components/
    ├── layout/             SiteHeader, SiteFooter (server), BackendStatus (client)
    ├── sections/           Hero, PlannedCards, Capabilities (server components)
    └── visualization/      the Intelligence Sphere (see below)
frontend/src/lib/api/
├── types.ts                API contract types (mirror backend schemas) + runtime checks
└── client.ts               fetch wrapper: base URL, timeout, error format -> ApiError
```

Server components are the default. Only code that needs the browser is a client component: today, `IntelligenceSphere`, `ScrollMotion` and `BackendStatus`.

## Design system

Tokens live in `globals.css` and become Tailwind utilities.

- Dark surfaces: `ink` (page), `surface`, `line`. Text: `bone`, `bone-soft`, `bone-mute`.
- Light sections ("paper"): `paper`, `paper-raised`, `paper-line`, text `ink`, `ink-soft`, `ink-mute`. Add the class `surface-light` to a section; buttons, links and focus colours switch automatically.
- Accents: `sand`, `warm-grey`, `cobalt`, `cobalt-deep` (links on paper), `ice`, `violet`, `gold`. Violet and gold are for graphics only, never text.
- Contrast ratios are calculated (WCAG formula) and listed on `/design`.

## The Intelligence Sphere

`src/components/visualization/`

| File | Responsibility |
|---|---|
| `sphere-engine.ts` | Pure logic, no DOM. Creates the particles (deterministic, seeded), including the orbital time ring, projects them to 2D with perspective and lighting, and defines the motion (breathing, a brighter band, drifting particles, the ring's own turn, thinning). Exports the lighting and motion constants. |
| `sphere-surface.ts` | The `SphereSurface` interface and `createSphereSurface()`: tries WebGL2, falls back to Canvas 2D. |
| `sphere-webgl.ts` | WebGL2 renderer. The vertex shader repeats the engine's projection and lighting on the GPU. |
| `sphere-canvas.ts` | Canvas 2D renderer (CPU projection, batched drawing). Fallback, and the still image for reduced motion. |
| `IntelligenceSphere.tsx` | The React component. One `requestAnimationFrame` loop, no React state per frame. |

Behaviour of the component:

- Renderer: WebGL2 unless reduced motion is on or WebGL2 is unavailable.
- Runs only while on screen and with the tab visible. Pointer influence only for a real mouse.
- Reduced motion: Canvas 2D, one still image, no loop; switches live if the preference changes.
- If WebGL loses its context and it does not return within 3 seconds, it switches to Canvas 2D.
- If frames are slow, it draws an even share of the particles; in the worst case it stops on the still image.
- Particle count by size: 16,000 (560 px and wider), 8,000 (400 to 559 px), 3,500 (smaller), plus the time ring: 1,500, 1,000 and 700.

The orbital time ring is a fourth particle layer (`LAYER_RING`) in the same data, so both renderers draw it through their normal path. It lies in the sphere's equatorial plane, so the view's tilt shows its near half in front of the sphere and its far half behind. Depth is drawn, not computed by a depth buffer: far-half particles are dimmed where they fall inside the sphere's disc. It is an open arc with 60 graduation marks (every fifth one longer and gold), brightest at its leading "now" mark. It turns with the sphere plus one extra turn every 240 seconds, and stands still with reduced motion. Its particles come from a separate random seed, so adding it did not change the approved sphere.

Why a hybrid: measured on one machine, Canvas 2D reached 8 to 29 fps with the approved density and WebGL2 held the display refresh rate. Evidence and method: `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md`.

Known constraint: the shader formulas and `projectSphere()` must change together. The pixel comparison in the review document is the check; an automated test is planned (Milestone 9).

## Home page

`Hero` (server component) places the text and the stage. The stage holds `IntelligenceSphere` (decorative, hidden from screen readers) and `PlannedCards`. From 1024 px wide: text on the left, the stage on the right with three cards placed around the sphere. Below that: the stage first, one card in the page flow under the sphere, then the text. The cards are a dark translucent surface without a blur (a blur over an animated canvas costs every frame); their text contrast is calculated for the worst case of a white particle behind them. `Capabilities` is a light section with the five planned capabilities, the target of the call to action.

## Backend

```text
backend/
├── app/
│   ├── main.py             create_app(settings): CORS, error handlers, routers
│   ├── core/config.py      Settings (pydantic-settings, NEXUS_* env vars), validated at startup
│   ├── core/errors.py      one error format for every error; no stack traces in responses
│   ├── api/health.py       GET /api/v1/health
│   └── schemas/            response models (health, errors)
└── tests/                  pytest + FastAPI TestClient
```

- Settings: `NEXUS_ENVIRONMENT`, `NEXUS_CORS_ORIGINS` (comma-separated, explicit origins only, no `*`), `NEXUS_API_PREFIX`. See `backend/.env.example`. An invalid value stops startup.
- CORS: only the listed origins, methods `GET` and `POST`, header `Content-Type`, no credentials. A preflight from another origin gets `400`; a simple request gets no `Access-Control-Allow-Origin`, so the browser blocks it.
- Errors: `{"error": {"code": "<machine_code>", "message": "<text>", "details": [{"field", "message"}] | null}}`.
- `/docs` and `/openapi.json` are disabled when `NEXUS_ENVIRONMENT=production`.
- API contract: Pydantic models in `app/schemas/` are the source; `frontend/src/lib/api/types.ts` mirrors them by hand and checks the shape at runtime. Change both together.
- Dependencies are pinned in `requirements.txt` (runtime) and `requirements-dev.txt` (tests).

The frontend calls the backend directly from the browser at `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`, inlined at build time; see `frontend/.env.example`).

## Security notes

- No secrets in the repository. `.env` files are ignored by Git; `.env.example` will list variable names only (Planned).
- CSV uploads (`POST /api/v1/datasets/validate`) are validated in memory and never stored: size limit checked on `Content-Length` and on the bytes read (5 MB default), row and column limits, `.csv` only, binary and UTF-16 files rejected, UTF-8 with Windows-1252 fallback, strict CSV parsing with safe error messages. Cell values are never evaluated; values that look like spreadsheet formulas are reported as warnings. Every data row is counted as valid or invalid; none is dropped silently. Limits: `NEXUS_UPLOAD_MAX_*` in `backend/.env.example`.
- Business figures (`POST /api/v1/datasets/analyze`) are computed only in the backend (`app/services/metrics.py`) with `Decimal` arithmetic and sent as decimal strings. Rows with errors are excluded and counted. Formulas and edge cases: `docs/METRICS.md`.
- Known limit: a request without `Content-Length` (chunked) is spooled by the multipart parser before the size check. A reverse proxy body limit is needed in production (Milestone 10).
- Persistence is Planned (Milestone 8).
- The `/lab` routes answer 404 in production builds.

## Decisions record

| Decision | Where |
|---|---|
| Modular monolith, no microservices | `NEXUS_BI_MASTER.md` |
| Hybrid visual direction (dark and paper sections), Intelligence Sphere as identity element | `NEXUS_BI_ROADMAP.md`, `/design` |
| Canvas 2D first, then WebGL2 with Canvas 2D fallback, no Three.js | `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md` |
