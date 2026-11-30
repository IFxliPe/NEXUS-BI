# NEXUS BI

**Turn business data into decisions.**

NEXUS BI is a web application for exploring business data. You upload a CSV file. The application validates it, calculates KPIs with deterministic code, and shows them in an interactive dashboard.

> **Status:** Early development. Nothing is implemented yet. This README only describes what exists in the repository.

## Planned architecture

| Part | Technology | Purpose |
|---|---|---|
| Frontend | Next.js, React, TypeScript | User interface in the browser |
| Backend | Python, FastAPI | API, data validation and KPI calculations |

The official health check endpoint will be `GET /api/v1/health`.

## Project documentation

- [NEXUS_BI_MASTER.md](NEXUS_BI_MASTER.md): full product and technical specification.

## Local setup

Setup instructions will be added once the frontend and backend exist.

## Data policy

The demo will use synthetic data only. It does not represent any real company.
