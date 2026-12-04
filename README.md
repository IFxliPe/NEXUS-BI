# NEXUS BI

**Turn business data into decisions.**

NEXUS BI is a web application for exploring business data. The goal: upload a CSV file, validate it, calculate KPIs with deterministic code, and explore them in an interactive dashboard.

> **Status: early development.** The business features are not implemented yet. What exists is the design foundation, the home page with a visual identity element (the Intelligence Sphere) and a minimal backend. See [Implemented and planned](#implemented-and-planned).

## Implemented and planned

| | State |
|---|---|
| Design system (tokens, typography, dark and paper surfaces) | Implemented. Reference page: `/design` |
| Intelligence Sphere with its orbital time ring (WebGL2 with Canvas 2D fallback, reduced-motion support) | Implemented. Visible on `/` and `/design` |
| Home page (hero, three Planned interface cards, planned capabilities section) | Implemented |
| Backend health endpoint `GET /api/v1/health` | Implemented |
| Backend settings from environment, narrow CORS, consistent error format | Implemented |
| Frontend to backend connection (live API status in the footer) | Implemented |
| CSV upload and validation (`/upload`, `POST /api/v1/datasets/validate`, column mapping, quality report, synthetic sample file) | Implemented |
| Metrics engine (`POST /api/v1/datasets/analyze`: revenue, cost, gross profit, gross margin, by month, category and region, with date and category filters; formulas in `docs/METRICS.md`) | Implemented |
| Interactive dashboard on `/upload` (KPI cards, monthly trend, category and region breakdowns, date and category filters, table views) | Implemented |
| Insights, report export | Planned |
| Backend API tests (`pytest`) | Implemented |
| Frontend tests and CI | Planned |

Roadmap: [NEXUS_BI_ROADMAP.md](NEXUS_BI_ROADMAP.md). Architecture: [ARCHITECTURE.md](ARCHITECTURE.md).

## Technology

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python, FastAPI, Pydantic, pydantic-settings |

## Run it locally

Developed and tested with Node.js 26, npm 11 and Python 3.15 on Windows. Other versions have not been tested. On Windows PowerShell, use `npm.cmd` instead of `npm` if scripts are blocked.

Frontend:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:3000` and `http://localhost:3000/design`. The footer shows the live backend status.

Optional: copy `frontend/.env.example` to `frontend/.env.local` to point at another backend URL.

Backend:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/api/v1/health` and `http://127.0.0.1:8000/docs`.

Settings come from `NEXUS_*` environment variables or `backend/.env` (see `backend/.env.example`). Invalid values stop the server at startup. Only the origins in `NEXUS_CORS_ORIGINS` may call the API from a browser (default: `http://localhost:3000`, `http://127.0.0.1:3000`). Every error uses the format `{"error": {"code", "message", "details"}}`.

## Checks

```powershell
cd frontend
npm.cmd run lint
npm.cmd run build

cd ..\backend
.\.venv\Scripts\python.exe -m pytest
```

Frontend tests are Planned.

## Documentation

- [NEXUS_BI_MASTER.md](NEXUS_BI_MASTER.md): product and technical specification.
- [docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md](docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md): measured comparison of the two sphere renderers and the migration outcome.

## Data policy

Demonstration data will be synthetic and labelled as such. It does not represent any real company.
