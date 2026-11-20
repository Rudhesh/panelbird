import uuid
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import decrypt_data
from app.models.user import User
from app.models.dashboard import Dashboard
from app.models.panel import Panel
from app.models.data_source import DataSource
from app.schemas.panel import PanelUpdate, PanelResponse, PanelDataResponse
from app.services.csv_service import query_csv_data

router = APIRouter()


@router.put("/{panel_id}", response_model=PanelResponse)
async def update_panel(
    panel_id: uuid.UUID,
    payload: PanelUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update panel properties, grid position, or query config."""
    # Verify ownership through dashboard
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
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Execute query for a panel and return its formatted series or aggregations."""
    stmt = (
        select(Panel)
        .join(Dashboard, Panel.dashboard_id == Dashboard.id)
        .where(Panel.id == panel_id, Dashboard.user_id == current_user.id)
    )
    result = await db.execute(stmt)
    panel = result.scalar_one_or_none()

    if not panel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Panel not found")

    if not panel.data_source_id:
        return PanelDataResponse(panel_id=panel.id, panel_type=panel.type, data={})

    # Fetch data source
    ds_stmt = select(DataSource).where(
        DataSource.id == panel.data_source_id,
        DataSource.user_id == current_user.id,
    )
    ds_result = await db.execute(ds_stmt)
    ds = ds_result.scalar_one_or_none()

    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data source not found")

    data: Dict[str, Any] = {}

    try:
        if ds.type == "csv":
            file_path = ds.csv_config.get("file_path") if ds.csv_config else None
            if not file_path:
                raise HTTPException(status_code=400, detail="CSV file location missing")
            data = query_csv_data(file_path, panel.query_config)

        elif ds.type == "mongodb":
            from motor.motor_asyncio import AsyncIOMotorClient
            uri = decrypt_data(ds.mongo_uri_encrypted)
            client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
            try:
                db_mongo = client[ds.mongo_database]
                col = db_mongo[ds.mongo_collection]
                limit = min(int(panel.query_config.get("limit", 1000)), 10000)

                cursor = col.find({}, {"_id": 0}).limit(limit)
                rows = await cursor.to_list(length=limit)
                data = {"rows": rows, "count": len(rows)}
            finally:
                client.close()

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to query panel data: {str(e)}")

    return PanelDataResponse(
        panel_id=panel.id,
        panel_type=panel.type,
        data=data,
    )
