import os
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import decrypt_data
from app.models.user import User
from app.models.dashboard import Dashboard
from app.models.panel import Panel
from app.models.data_source import DataSource
from app.schemas.dashboard import (
    DashboardCreate,
    DashboardUpdate,
    DashboardResponse,
    DashboardListResponse,
)
from app.schemas.panel import PanelCreate, PanelResponse
from app.schemas.autodetect import StarterDashboardRequest
from app.services.detector_service import detect_columns, generate_starter_panels

router = APIRouter()


@router.post("", response_model=DashboardResponse, status_code=status.HTTP_201_CREATED)
async def create_dashboard(
    payload: DashboardCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new dashboard with optional initial panels."""
    dashboard = Dashboard(
        user_id=current_user.id,
        name=payload.name,
        description=payload.description,
        is_default=payload.is_default,
        layout=payload.layout,
    )
    db.add(dashboard)
    await db.flush()

    if payload.panels:
        for p in payload.panels:
            panel = Panel(
                dashboard_id=dashboard.id,
                type=p.type,
                title=p.title,
                config=p.config,
                grid_pos=p.grid_pos,
                data_source_id=p.data_source_id,
                query_config=p.query_config,
            )
            db.add(panel)

    await db.commit()

    # Re-fetch with panels loaded
    stmt = (
        select(Dashboard)
        .options(selectinload(Dashboard.panels))
        .where(Dashboard.id == dashboard.id)
    )
    res = await db.execute(stmt)
    saved = res.scalar_one()
    return DashboardResponse.model_validate(saved)


@router.get("", response_model=DashboardListResponse)
async def list_dashboards(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all dashboards owned by current user."""
    query = (
        select(Dashboard)
        .options(selectinload(Dashboard.panels))
        .where(Dashboard.user_id == current_user.id)
        .order_by(Dashboard.created_at.desc())
    )
    res = await db.execute(query.offset(skip).limit(limit))
    dashboards = res.scalars().all()

    count_query = select(func.count(Dashboard.id)).where(Dashboard.user_id == current_user.id)
    count_res = await db.execute(count_query)
    total = count_res.scalar() or 0

    return DashboardListResponse(
        dashboards=[DashboardResponse.model_validate(d) for d in dashboards],
        total=total,
    )


@router.get("/{dashboard_id}", response_model=DashboardResponse)
async def get_dashboard(
    dashboard_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a dashboard and all its panels."""
    stmt = (
        select(Dashboard)
        .options(selectinload(Dashboard.panels))
        .where(Dashboard.id == dashboard_id, Dashboard.user_id == current_user.id)
    )
    res = await db.execute(stmt)
    dashboard = res.scalar_one_or_none()

    if not dashboard:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dashboard not found")

    return DashboardResponse.model_validate(dashboard)


@router.put("/{dashboard_id}", response_model=DashboardResponse)
async def update_dashboard(
    dashboard_id: uuid.UUID,
    payload: DashboardUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update dashboard layout, title, or settings."""
    stmt = (
        select(Dashboard)
        .options(selectinload(Dashboard.panels))
        .where(Dashboard.id == dashboard_id, Dashboard.user_id == current_user.id)
    )
    res = await db.execute(stmt)
    dashboard = res.scalar_one_or_none()

    if not dashboard:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dashboard not found")

    if payload.name is not None:
        dashboard.name = payload.name
    if payload.description is not None:
        dashboard.description = payload.description
    if payload.is_default is not None:
        dashboard.is_default = payload.is_default
    if payload.layout is not None:
        dashboard.layout = payload.layout

    await db.commit()
    await db.refresh(dashboard)
    return DashboardResponse.model_validate(dashboard)


@router.delete("/{dashboard_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dashboard(
    dashboard_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a dashboard and all its child panels."""
    stmt = select(Dashboard).where(Dashboard.id == dashboard_id, Dashboard.user_id == current_user.id)
    res = await db.execute(stmt)
    dashboard = res.scalar_one_or_none()

    if not dashboard:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dashboard not found")

    await db.delete(dashboard)
    await db.commit()


@router.post("/{dashboard_id}/panels", response_model=PanelResponse, status_code=status.HTTP_201_CREATED)
async def add_panel_to_dashboard(
    dashboard_id: uuid.UUID,
    payload: PanelCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a panel to an existing dashboard."""
    # Verify ownership
    stmt = select(Dashboard).where(Dashboard.id == dashboard_id, Dashboard.user_id == current_user.id)
    res = await db.execute(stmt)
    dashboard = res.scalar_one_or_none()

    if not dashboard:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dashboard not found")

    panel = Panel(
        dashboard_id=dashboard.id,
        type=payload.type,
        title=payload.title,
        config=payload.config,
        grid_pos=payload.grid_pos,
        data_source_id=payload.data_source_id,
        query_config=payload.query_config,
    )
    db.add(panel)
    await db.commit()
    await db.refresh(panel)
    return PanelResponse.model_validate(panel)


@router.post("/from-datasource/{ds_id}", response_model=DashboardResponse, status_code=status.HTTP_201_CREATED)
async def create_starter_dashboard_from_datasource(
    ds_id: uuid.UUID,
    payload: Optional[StarterDashboardRequest] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Auto-detect column schema and generate a ready-made starter dashboard with 4 panels."""
    stmt = select(DataSource).where(DataSource.id == ds_id, DataSource.user_id == current_user.id)
    res = await db.execute(stmt)
    ds = res.scalar_one_or_none()

    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data source not found")

    columns = []
    sample_data = []

    if ds.type == "csv" and ds.csv_config:
        columns = ds.csv_config.get("columns", [])
        file_path = ds.csv_config.get("file_path")
        if file_path and os.path.exists(file_path):
            try:
                import polars as pl
                df = pl.read_csv(file_path, n_rows=5)
                sample_data = df.to_dicts()
            except Exception:
                pass
    elif ds.type == "mongodb":
        if not ds.mongo_uri_encrypted or not ds.mongo_database or not ds.mongo_collection:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="MongoDB data source configuration is incomplete",
            )
        from motor.motor_asyncio import AsyncIOMotorClient
        try:
            uri = decrypt_data(ds.mongo_uri_encrypted)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to decrypt MongoDB credentials: {str(e)}",
            )
        client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
        try:
            db_mongo = client[ds.mongo_database]
            col = db_mongo[ds.mongo_collection]
            cursor = col.find({}).limit(5)
            async for doc in cursor:
                doc["_id"] = str(doc["_id"])
                sample_data.append(doc)
            if sample_data:
                for k, v in sample_data[0].items():
                    if k != "_id":
                        columns.append({"name": k, "type": type(v).__name__})
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to inspect MongoDB collection: {str(e)}",
            )
        finally:
            client.close()

    analysis = detect_columns(columns, sample_data)
    starter_panels = generate_starter_panels(str(ds.id), ds.name, analysis)

    dashboard_name = (payload.name if payload and payload.name else None) or f"{ds.name} Dashboard"
    dashboard_desc = (payload.description if payload and payload.description else None) or f"Auto-generated starter dashboard for {ds.name}"

    dashboard = Dashboard(
        user_id=current_user.id,
        name=dashboard_name,
        description=dashboard_desc,
        is_default=True,
        layout=[p["grid_pos"] for p in starter_panels],
    )
    db.add(dashboard)
    await db.flush()

    for p in starter_panels:
        panel = Panel(
            dashboard_id=dashboard.id,
            type=p["type"],
            title=p.get("title"),
            config=p.get("config", {}),
            grid_pos=p.get("grid_pos", {}),
            data_source_id=ds.id,
            query_config=p.get("query_config", {}),
        )
        db.add(panel)

    await db.commit()

    # Re-query with panels loaded
    out_stmt = (
        select(Dashboard)
        .options(selectinload(Dashboard.panels))
        .where(Dashboard.id == dashboard.id)
    )
    out_res = await db.execute(out_stmt)
    full_dashboard = out_res.scalar_one()

    return DashboardResponse.model_validate(full_dashboard)
