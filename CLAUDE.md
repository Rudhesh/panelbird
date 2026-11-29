# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Panelbird** is a full-stack dashboard application for small businesses — a simplified Grafana alternative. Users connect data sources (CSV, MongoDB), auto-detect columns, and generate starter dashboards with drag-and-drop panels (timeseries, bar, stat, table, gauge, pie).

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, uPlot (timeseries), ECharts (bar/gauge/pie), react-grid-layout, TanStack Query
- **Backend**: Python 3.11, FastAPI, SQLAlchemy 2.0 (async), PostgreSQL, MongoDB (motor async driver), polars for CSV processing
- **Auth**: Server-side sessions with HTTP-only cookies, bcrypt password hashing
- **Security**: Fernet encryption for data source credentials, parameterized queries, ownership checks, read-only MongoDB queries

## Development Commands

### Backend (from `backend/` directory)
```bash
# Install dependencies
pip install -e ".[dev]"

# Run dev server (with auto-reload)
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Run tests
pytest
pytest -v                    # verbose
pytest tests/test_csv_service.py  # single test file
pytest -k "test_name"        # run specific test

# Lint & format
ruff check .
ruff format .

# Type check
mypy app/
```

### Frontend (from `frontend/` directory)
```bash
# Install dependencies
npm install

# Run dev server
npm run dev

# Build for production
npm run build

# Lint
npm run lint

# Run tests
npm test
npm run test:watch
```

### Docker (from project root)
```bash
# Start all services (postgres, mongo, backend, frontend)
docker-compose up -d

# View logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Stop services
docker-compose down

# Rebuild after dependency changes
docker-compose up -d --build
```

## Architecture

### Monorepo Structure
```
Panelbird/
├── backend/
│   ├── app/
│   │   ├── api/v1/           # FastAPI routers (auth, datasources, dashboards, panels)
│   │   ├── core/             # config, database, security, deps
│   │   ├── models/           # SQLAlchemy models (User, DataSource, Dashboard, Panel)
│   │   ├── schemas/          # Pydantic models for request/response
│   │   ├── services/         # Business logic (csv_service, detector_service)
│   │   └── main.py           # FastAPI app entry point
│   ├── tests/
│   ├── pyproject.toml
│   └── alembic/              # Database migrations
├── frontend/
│   ├── src/
│   │   ├── app/              # Next.js App Router pages
│   │   │   ├── (auth)/       # login, signup pages
│   │   │   └── (dashboard)/  # protected dashboard routes
│   │   ├── components/       # React components
│   │   │   ├── ui/           # Base UI components (Button, Card, Table, Modal)
│   │   │   └── panels/       # Panel-specific components (TimeseriesChart, etc.)
│   │   ├── lib/              # API client, auth context, utilities
│   │   └── styles/           # Global styles, Tailwind config
│   ├── package.json
│   └── tsconfig.json
├── docker-compose.yml
└── README.md
```

### Key Data Flows

1. **Auth Flow**: User signs up/logs in → backend sets HTTP-only cookie with session token → frontend reads `/auth/me` on load → React context provides user state
2. **Data Source Creation**: 
   - CSV: Upload → parse with polars → detect columns → store file path + column info in DB
   - MongoDB: Store encrypted URI + database/collection → test connection on save
3. **Auto-Detect & Dashboard Generation**: 
   - Analyze data source columns → identify time/metric/category columns → generate 4 starter panels (stat, timeseries/bar, bar, table) → create dashboard with panels
4. **Panel Data Fetching**: 
   - Frontend requests `/panels/{id}/data` with optional time range → backend queries CSV (polars) or MongoDB (motor) → returns formatted data for chart type

### Important Patterns

**Backend - Ownership Checks**: Every endpoint verifies `Dashboard.user_id == current_user.id` via SQLAlchemy joins before allowing access.

**Backend - Encrypted Credentials**: MongoDB URIs stored encrypted with Fernet (`cryptography` library), decrypted only at query time.

**Backend - CSV Processing**: Uses `polars` for fast CSV parsing. `query_csv_data()` in `csv_service.py` handles aggregations (count, sum, avg, min, max) by time buckets.

**Frontend - API Client**: Axios instance with `withCredentials: true` for cookies. All API calls in `src/lib/api.ts` with typed interfaces.

**Frontend - Auth Context**: `src/lib/auth.tsx` provides `useAuth()` hook with user state, login/signup/logout, and auto-refresh on mount.

**Frontend - Dashboard Page**: `src/app/(dashboard)/dashboard/[id]/page.tsx` fetches dashboard + all panel data, renders first panel as chart/table.

## Common Tasks

### Adding a New Panel Type
1. Backend: Add type to `Panel.type` enum in `models/panel.py` and `schemas/panel.py`
2. Backend: Handle in `detector_service.py` suggested panels generation
3. Frontend: Add component in `components/panels/`, update dashboard page to render it

### Adding a New Data Source Type
1. Backend: Add type to `DataSource.type` enum, create config schema, add test/sync logic in `datasources.py`
2. Backend: Add query logic in `panels.py` get_panel_data endpoint
3. Frontend: Add form in datasources page, update API types in `lib/api.ts`

### Running Migrations
```bash
cd backend
alembic revision --autogenerate -m "description"
alembic upgrade head
```

## Environment Variables

### Backend (`.env` in `backend/`)
```
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/panelbird
MONGODB_URI=mongodb://localhost:27017
SECRET_KEY=your-secret-key-change-in-production
ENCRYPTION_KEY=your-32-byte-base64-encoded-key
CORS_ORIGINS=["http://localhost:3000"]
UPLOAD_DIR=./uploads
```

### Frontend (`.env.local` in `frontend/`)
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Testing Notes

- Backend: `pytest` with `pytest-asyncio` for async tests. Tests in `backend/tests/`
- Frontend: Jest + React Testing Library. Tests in `frontend/src/**/*.test.tsx`

## Key Files to Reference

| Purpose | File |
|---------|------|
| API endpoints | `backend/app/api/v1/*.py` |
| Database models | `backend/app/models/*.py` |
| Pydantic schemas | `backend/app/schemas/*.py` |
| CSV processing | `backend/app/services/csv_service.py` |
| Auto-detection | `backend/app/services/detector_service.py` |
| Auth logic | `backend/app/api/v1/auth.py`, `backend/app/core/security.py` |
| Frontend API client | `frontend/src/lib/api.ts` |
| Auth context | `frontend/src/lib/auth.tsx` |
| Dashboard page | `frontend/src/app/(dashboard)/dashboard/[id]/page.tsx` |
| Data sources page | `frontend/src/app/(dashboard)/datasources/page.tsx` |
| UI components | `frontend/src/components/ui/*.tsx` |