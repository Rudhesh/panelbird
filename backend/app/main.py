from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import get_settings
from app.core.database import init_db, close_db
from app.api.v1 import auth, datasources, dashboards, panels
import os
import subprocess


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup - run migrations first (works on free tier Render)
    try:
        # Find backend directory (where alembic.ini lives)
        current_dir = os.path.dirname(os.path.abspath(__file__))  # backend/app/
        backend_dir = os.path.dirname(current_dir)  # backend/

        # Verify alembic.ini exists
        alembic_ini = os.path.join(backend_dir, "alembic.ini")
        print(f"Looking for alembic.ini at: {alembic_ini}, exists: {os.path.exists(alembic_ini)}")

        # Check current revision first
        result_current = subprocess.run(
            ["python", "-m", "alembic", "current"],
            cwd=backend_dir,
            capture_output=True,
            text=True,
            timeout=30,
        )
        print(f"Current revision: {result_current.stdout}")

        result = subprocess.run(
            ["python", "-m", "alembic", "upgrade", "head"],
            cwd=backend_dir,
            capture_output=True,
            text=True,
            timeout=60,
        )
        print(f"Migration exit code: {result.returncode}")
        if result.stdout:
            print(f"Migration stdout: {result.stdout}")
        if result.stderr:
            print(f"Migration stderr: {result.stderr}")
        if result.returncode != 0:
            print("Migration FAILED")
        else:
            print("Migrations applied successfully")
    except Exception as e:
        print(f"Migration error (non-fatal): {e}")

    # Existing init_db() call
    skip_db_init = os.getenv("SKIP_DB_INIT", "false").lower() == "true"
    if not skip_db_init:
        await init_db()
    yield
    # Shutdown
    await close_db()


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="Panelbird Dashboard API",
    version="0.1.0",
    lifespan=lifespan,
    debug=settings.debug,
)

# Innermost catch-all middleware (registered before CORSMiddleware so CORS wraps its 500 responses)
@app.middleware("http")
async def catch_exceptions_middleware(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        return JSONResponse(
            status_code=500,
            content={"detail": f"Internal server error: {str(exc)}"},
        )


# CORS (outermost middleware so all responses, including errors, include CORS headers)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(datasources.router, prefix="/api/v1/datasources", tags=["datasources"])
app.include_router(dashboards.router, prefix="/api/v1/dashboards", tags=["dashboards"])
app.include_router(panels.router, prefix="/api/v1/panels", tags=["panels"])


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "panelbird-api"}


@app.get("/")
async def root():
    return {
        "name": settings.app_name,
        "version": "0.1.0",
        "docs": "/docs",
    }