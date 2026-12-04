from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.database import init_db, close_db
from app.api.v1 import auth, datasources, dashboards, panels
import os


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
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

# CORS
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