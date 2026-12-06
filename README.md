# Panelbird — Lightweight Dashboard App

A Grafana-style dashboard web app for small businesses. Connect your data (CSV, MongoDB) and see beautiful, live dashboards within minutes — no query language, no JSON editing.

## Tech Stack

- **Frontend**: Next.js 14 (App Router) + React 18 + TypeScript + Tailwind CSS
- **Charts**: uPlot (time-series) + ECharts (bar, gauge, pie)
- **Grid**: react-grid-layout (drag & resize)
- **Backend**: Python 3.11 + FastAPI + SQLAlchemy 2.0 (async)
- **Database**: PostgreSQL (app data) + MongoDB (user data connections)
- **Auth**: Server-side sessions with HTTP-only cookies, bcrypt password hashing
- **Encryption**: Fernet (cryptography) for data source credentials at rest

## Quick Start (Docker)

```bash
# 1. Clone and enter directory
cd panelbird

# 2. Copy environment file
cp .env.example .env

# 3. Start all services
docker-compose up --build

# 4. Open http://localhost:3000
```

Services:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs
- PostgreSQL: localhost:5432
- MongoDB: localhost:27017

## Manual Setup (Development)

### Backend

```bash
cd backend

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies
pip install -e ".[dev]"

# Set up environment
cp ../.env.example .env
# Edit .env with your settings

# Run migrations
alembic upgrade head

# Start server
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend

# Install dependencies
npm install

# Set up environment
cp ../.env.example .env.local
# Edit .env.local if needed

# Start dev server
npm run dev
```

## Project Structure

```
panelbird/
├── backend/
│   ├── app/
│   │   ├── api/v1/         # API routes (auth, data_sources, dashboards, panels)
│   │   ├── core/           # Config, security, database, dependencies
│   │   ├── models/         # SQLAlchemy models (User, DataSource, Dashboard, Panel)
│   │   ├── schemas/        # Pydantic request/response models
│   │   ├── services/       # Business logic (CSV, MongoDB, auto-detect, generator)
│   │   └── main.py         # FastAPI app entry point
│   ├── tests/              # Pytest tests
│   ├── alembic/            # Database migrations
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/            # Next.js App Router pages
│   │   │   ├── (auth)/     # Login, signup
│   │   │   ├── (dashboard)/ # Protected dashboard routes
│   │   │   └── api/        # Frontend API routes (proxy)
│   │   ├── components/     # React components (ui, panels, grid, charts, forms)
│   │   ├── lib/            # Utilities (API client, auth context)
│   │   ├── hooks/          # Custom React hooks
│   │   ├── types/          # TypeScript types
│   │   └── styles/         # Global CSS (Tailwind)
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

## API Endpoints (v1)

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/signup` | Register new user |
| POST | `/api/v1/auth/login` | Login (sets HTTP-only cookie) |
| POST | `/api/v1/auth/logout` | Clear session cookie |
| GET | `/api/v1/auth/me` | Get current user |

### Data Sources (coming in Milestone b)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/data-sources` | Create data source (CSV/MongoDB) |
| GET | `/api/v1/data-sources` | List user's data sources |
| POST | `/api/v1/data-sources/{id}/test` | Test connection |
| POST | `/api/v1/data-sources/{id}/sync` | Sync schema/preview |

### Dashboards (coming in Milestone c-e)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/dashboards` | Create dashboard |
| GET | `/api/v1/dashboards` | List user's dashboards |
| GET | `/api/v1/dashboards/{id}` | Get dashboard with panels |
| PUT | `/api/v1/dashboards/{id}` | Update dashboard |
| DELETE | `/api/v1/dashboards/{id}` | Delete dashboard |

### Panels
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/dashboards/{id}/panels` | Add panel |
| PUT | `/api/v1/panels/{id}` | Update panel |
| DELETE | `/api/v1/panels/{id}` | Delete panel |
| POST | `/api/v1/panels/{id}/data` | Execute panel query |

## Security Features

- **No secrets in git**: `.env` and `.env.*` in `.gitignore`
- **Encrypted credentials**: Fernet encryption for data source configs at rest
- **Per-request decryption**: Credentials decrypted only in request scope
- **Read-only queries**: MongoDB `find`/`aggregate` only; CSV in-memory
- **Timeouts & limits**: 30s query timeout, 10k row limit
- **Parameterized queries**: SQLAlchemy ORM / MongoDB driver params
- **Ownership checks**: Every endpoint validates `user_id == current_user.id`
- **No password logging**: Structured logging excludes sensitive fields
- **HTTP-only cookies**: `SameSite=Lax`, `Secure` in production

## Testing

```bash
# Backend tests
cd backend
pytest -v

# Frontend tests
cd frontend
npm test
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `SECRET_KEY` | JWT/session signing key (min 32 chars) | Yes |
| `ENCRYPTION_KEY` | Fernet key for credential encryption | Yes |
| `MONGODB_URI` | MongoDB connection string | Yes |
| `CORS_ORIGINS` | Allowed frontend origins | Yes |
| `SESSION_SECURE` | Cookie secure flag (true in prod) | No |
| `MAX_UPLOAD_SIZE` | Max CSV upload size in bytes | No |

Generate keys:
```bash
# Secret key
python -c "import secrets; print(secrets.token_urlsafe(32))"

# Encryption key
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

## Milestones

| Milestone | Status | Description |
|-----------|--------|-------------|
| (a) Project Setup & Auth | ✅ Done | Docker, PostgreSQL, Next.js, FastAPI, signup/login/me |
| (b) Data Upload & Connection | ✅ Done | CSV upload & storage, MongoDB connect, test/sync, column preview |
| (c) Auto-Detect & Starter Dashboard | ✅ Done | Heuristic schema analysis → 4-panel instant starter dashboard |
| (d) Panel Grid & 5 Types | ⏳ Next | Drag/resize grid, timeseries, bar, stat, table, gauge |
| (e) Save/Load Dashboards | ⏳ Pending | Multiple dashboards, persist layout & config |
| (f) Visual Polish | ⏳ Pending | Dark/light theme, Grafana-inspired styling, tooltips |

## Dashboard Visualizations

The following images demonstrate the dashboard functionality with MongoDB data sources:

**Image 1:** Time-series chart showing revenue data from MongoDB with space-separated datetime format support

![Revenue over Time chart](docs/images/1.png)

**Image 2:** Complete dashboard with multiple panels including revenue statistics, time-series, category breakdown, and data table

![T company Dashboard](docs/images/2.png)

**Image 3:** Panelbird landing page showing the core value proposition

![Panelbird landing page](docs/images/3.png)

**Image 4:** Grafana-style data visualization interface demonstrating advanced charting capabilities

![Grafana interface](docs/images/4.png)

## License

MIT