# NEXUS BI — Roadmap

> Last verified against the repository: 2026-11-30.
> This file separates what **exists** from what is **planned**. The repository is the source of truth; if this file and the code disagree, the code wins and this file must be fixed.

Status words used below:

- **Done**: implemented and checked as stated.
- **Partial**: some of it exists.
- **Planned**: nothing exists yet.

## Current state, verified

| Area | State | Evidence |
|---|---|---|
| Backend | **Partial.** FastAPI app with one endpoint, `GET /api/v1/health`. No upload, validation, calculation, configuration or CORS. | `backend/app/main.py` (7 lines) |
| Frontend foundation | **Done.** Next.js 16, React 19, TypeScript (strict), Tailwind 4. Design tokens, Anybody and Geist fonts, light and dark surfaces. | `npm run lint` and `npm run build` pass |
| Frontend to backend connection | **Planned.** The frontend never calls the API. | No `fetch` to the backend anywhere |
| Home page `/` | **Old.** It still renders the first hero (tangled SVG strands), which the project owner rejected. | `src/app/page.tsx` |
| Design reference `/design` | **Done.** Colours with calculated contrast ratios, type, spacing, light section, and three live Intelligence Spheres. | Browser verified |
| Intelligence Sphere | **Done.** Static sphere, slow rotation and breathing, pointer influence on desktop, pause when hidden or off screen, reduced motion. **Hybrid renderer: WebGL2 first, Canvas 2D fallback.** | `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md`, section 12 |
| Orbital time ring | **Planned.** | |
| Floating interface cards | **Planned.** | |
| Automated tests | **Planned.** There are no frontend or backend tests. | No `tests/`, no test script |
| Continuous integration | **Planned.** | No `.github/workflows` |
| Git | `main` is 2 commits ahead of `origin/main`. `frontend/` and `docs/` have never been committed. Nothing has been pushed. | `git status` |

Known leftovers to clean up (technical debt):

- The first hero: `components/flow/FlowBackdrop.tsx`, `components/flow/strands.ts`, and the `.strand`, `.flow-mask`, `strand-in` styles in `globals.css`.
- Unused template images in `frontend/public/` and the template `frontend/README.md`.
- The root `README.md` still says "Nothing is implemented yet".
- Shader formulas and CPU formulas of the sphere are kept in step by hand (no automatic check).
- No `.env.example`, no backend settings module.

## Milestones

The order follows the master protocol. Two adjustments are explained at the end of this file.

### Milestone 1 — Premium Visual Experience (in progress)

Goal: the home page shows the approved hybrid identity, led by the Intelligence Sphere, and the rejected first hero is gone.

Done: design tokens, hybrid colour system, typography, the sphere and its hybrid renderer.

Remaining scope:

1. **Orbital time ring**: a thin ring of particles with graduation marks that passes **behind and in front of** the sphere (real depth), built in the sphere engine so both renderers draw it. It reads as a timeline axis, not a decorative orbit.
2. **Three floating interface cards**: business performance, data structure and validation, profitability and margin. Glass look, no invented figures, each marked **Planned**. The sphere stays dominant.
3. **Hero composition** on `/`: minimal header, the approved headline, supporting text and call to action on the left, sphere with ring and cards on the right, soft ambient light. A deliberate mobile composition (sphere above the text, one card), not a scaled-down desktop.
4. **Capabilities section** (light, "paper" surface) with the five planned capabilities, each marked **Planned**. It is the target of the call to action `#capabilities`, which today leads nowhere.
5. **Removal of the first hero** and the other leftovers listed above.
6. Accessibility, responsive behaviour and reduced motion checked at desktop, tablet and mobile.
7. Documentation updated.

Acceptance criteria:

- `/` renders the new hero. Headline, supporting text and call to action are the approved copy, unchanged.
- The ring is visibly behind the sphere on one half of its path and in front on the other, in WebGL2 and in the Canvas 2D fallback.
- Cards carry the **Planned** badge and contain no business figures.
- The call to action scrolls to a real `#capabilities` section.
- Reduced motion: no rotation and no ring movement; the page is complete without animation.
- No horizontal overflow at 1440, 768 and 390 px wide. Text contrast meets WCAG AA (calculated). Keyboard focus is visible.
- Measured frame rate with the ring on this machine: at least 60 fps on the default GPU, and the existing fallbacks still work.
- `FlowBackdrop.tsx`, `strands.ts` and their styles are deleted, and nothing references them.
- `npm run lint` and `npm run build` pass. No console errors in the browser at the three widths.
- A local Git commit exists. Nothing is pushed.

Risks: the ring adds a fourth layer to the shader and to the Canvas 2D renderer (both must match, which is checked by pixel comparison); the cards use translucent surfaces over an animated canvas (a real blur is expensive, so a non-blurred glass look is the default and any blur is measured first).

### Milestone 2 — Application Architecture

Goal: a frontend and a backend that talk to each other in a structured, configurable way.

Includes the original first milestone that was never completed: the frontend calls `GET /api/v1/health` and shows the answer.

- Backend: settings from environment variables with startup validation, narrow CORS, API prefix, consistent error format, `.env.example`.
- Typed API contract between the two sides.
- Project structure review (`api`, `core`, `schemas`, `services`) with only the folders that have content.
- Backend test setup (`pytest`, `httpx`) and the first API tests.

Acceptance: both apps start with documented commands, the browser shows the backend's answer, a request from a non-allowed origin is rejected, tests pass.

### Milestone 3 — Data Upload and Validation

Secure CSV upload (size and type limits, encoding, parse errors without stack traces, no formula execution), column detection and manual mapping, data preview, data-quality report, useful validation messages. A synthetic retail sample file, clearly labelled as synthetic.

Acceptance: valid files accepted; empty, malformed, oversized and unsupported files rejected with clear messages; no rows silently dropped; unit and API tests for both cases.

### Milestone 4 — Business Intelligence Engine

Deterministic revenue, cost, gross profit and gross margin in the Python backend, with documented formulas and behaviour for zero revenue, missing values and duplicate order identifiers. Pandas and NumPy only when justified.

Acceptance: formulas match their documentation; zero revenue gives an unavailable margin, not infinity; results are reproducible and tested.

### Milestone 5 — Interactive Dashboard

KPI cards, revenue trend, category and profitability views, date and category filters, loading, empty and error states.

Acceptance: the dashboard shows backend results only; filters change the figures correctly; no chart is drawn from missing data.

### Milestone 6 — Explainable Insights

Rule-based findings computed from validated aggregates, each with evidence, baseline, filters and limitations. AI explanations only if justified, grounded in computed metrics, with a non-AI fallback.

### Milestone 7 — Reporting and Export

Downloadable summary of the filtered analysis, with spreadsheet formula injection protection and tests.

### Milestone 8 — Persistence and Security

Evaluate PostgreSQL where persistence is justified; authentication and authorisation before any private data is stored; retention and deletion rules; secure configuration; security review.

### Milestone 9 — Quality Assurance

Unit, integration, end-to-end, accessibility, responsive, performance and security testing. Includes an automated browser test that compares the WebGL2 and Canvas 2D sphere renderings, and GitHub Actions running lint, type checks and tests.

### Milestone 10 — Production Readiness

Documentation, production configuration, monitoring, deployment instructions, public demo with synthetic data, case study. **Any public deployment needs the owner's explicit authorisation.**

## Reasoning for the adjustments

1. **The capabilities section moves into Milestone 1.** The home page call to action points to `#capabilities`, which does not exist. Leaving a dead link on the home page is a defect, and the section is small. The other landing sections (problem, transformation, closing) are **not** scheduled before Milestone 5: they add no product value yet. They can be built inside Milestone 10, or earlier if the owner asks.
2. **The frontend to backend connection moves into Milestone 2.** It was the first milestone of the original plan and was never finished while the visual work took priority. It is a prerequisite for every data milestone, so it opens the functional work.
3. **Order otherwise unchanged.** Milestones 3 to 10 follow the protocol, because each depends on the previous one (validated data before calculations, calculations before the dashboard).

## Stopping points

Work stops at the end of each milestone for review, and always before: pushing to GitHub, a public deployment, paid services, external services needing credentials, destructive operations, or a change of product direction.
