import uuid
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.models.dashboard import Dashboard
from app.models.panel import Panel
from app.models.data_source import DataSource
from app.schemas.panel import PanelUpdate, PanelResponse, PanelDataResponse, PanelDataRequest
from app.services.csv_service import query_csv_data
from app.services.mongo_service import query_mongodb_data
from app.services.api_service import fetch_api_data

router = APIRouter()


@router.get("/{panel_id}", response_model=PanelResponse)
async def get_panel(
    panel_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a single panel owned by the current user."""
    stmt = (
        select(Panel)
        .join(Dashboard, Panel.dashboard_id == Dashboard.id)
        .where(Panel.id == panel_id, Dashboard.user_id == current_user.id)
    )
    result = await db.execute(stmt)
    panel = result.scalar_one_or_none()

    if not panel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel not found")

    return PanelResponse.model_validate(panel)


@router.put("/{panel_id}", response_model=PanelResponse)
async def update_panel(
    panel_id: uuid.UUID,
    payload: PanelUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update panel properties, grid position, or query config."""
    stmt = (
        select(Panel)
        .join(Dashboard, Panel.dashboard_id == Dashboard.id)
        .where(Panel.id == panel_id, Dashboard.user_id == current_user.id)
    )
    result = await db.execute(stmt)
    panel = result.scalar_one_or_none()

    if not panel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel not found")

    if payload.type is not None:
        panel.type = payload.type
    if payload.title is not None:
        panel.title = payload.title
    if payload.config is not None:
        panel.config = payload.config
    if payload.grid_pos is not None:
        panel.grid_pos = payload.grid_pos
    if payload.data_source_id is not None:
        panel.data_source_id = payload.data_source_id
    if payload.query_config is not None:
        panel.query_config = payload.query_config

    await db.commit()
    await db.refresh(panel)
    return PanelResponse.model_validate(panel)


@router.delete("/{panel_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_panel(
    panel_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a panel from a dashboard."""
    stmt = (
        select(Panel)
        .join(Dashboard, Panel.dashboard_id == Dashboard.id)
        .where(Panel.id == panel_id, Dashboard.user_id == current_user.id)
    )
    result = await db.execute(stmt)
    panel = result.scalar_one_or_none()

    if not panel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel not found")

    await db.delete(panel)
    await db.commit()


@router.post("/{panel_id}/data", response_model=PanelDataResponse)
async def get_panel_data(
    panel_id: uuid.UUID,
    payload: Optional[PanelDataRequest] = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Execute query for a panel and return its formatted series, scalar, or table data."""
    stmt = (
        select(Panel)
        .join(Dashboard, Panel.dashboard_id == Dashboard.id)
        .where(Panel.id == panel_id, Dashboard.user_id == current_user.id)
    )
    result = await db.execute(stmt)
    panel = result.scalar_one_or_none()

    if not panel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel not found")

    time_range = payload.time_range if payload else None

    if not panel.data_source_id:
        return PanelDataResponse(panel_id=panel.id, panel_type=panel.type, data={}, time_range=time_range)

    ds_stmt = select(DataSource).where(
        DataSource.id == panel.data_source_id,
        DataSource.user_id == current_user.id,
    )
    ds_result = await db.execute(ds_stmt)
    ds = ds_result.scalar_one_or_none()

    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data source not found")

    query_config: Dict[str, Any] = {**(panel.query_config or {}), "panel_type": panel.type}
    data: Dict[str, Any] = {}

    try:
        if ds.type == "csv":
            file_path = ds.csv_config.get("file_path") if ds.csv_config else None
            if not file_path:
                raise HTTPException(status_code=400, detail="CSV file location missing")
            data = query_csv_data(file_path, query_config, time_range=time_range)

        elif ds.type == "mongodb":
            data, _, _ = await query_mongodb_data(ds, query_config, time_range=time_range)

        elif ds.type == "api":
            records, columns, _ = await fetch_api_data(ds, time_range=time_range)
            # Convert records into frontend-expected format: {series: [...], x: "...", y: "..."}
            # Get x_column and y_column from query_config
            x_col = query_config.get("x") or query_config.get("x_column")
            y_col = query_config.get("y") or query_config.get("y_column") or query_config.get("metric")
            data = {
                "series": records,
                "x": x_col,
                "y": y_col,
            }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to query panel data: {str(e)}")

    return PanelDataResponse(
        panel_id=panel.id,
        panel_type=panel.type,
        data=data,
        time_range=time_range,
    )
