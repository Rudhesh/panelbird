from uuid import UUID
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class PanelBase(BaseModel):
    type: str = Field(..., pattern="^(timeseries|area|bar|stat|table|gauge|pie)$")
    title: Optional[str] = Field(None, max_length=100)
    config: Dict[str, Any] = Field(default_factory=dict)
    grid_pos: Dict[str, Any] = Field(..., description="x, y, w, h position in 12-column grid")
    data_source_id: Optional[UUID] = None
    query_config: Dict[str, Any] = Field(default_factory=dict)


class PanelCreate(PanelBase):
    pass


class PanelUpdate(BaseModel):
    type: Optional[str] = Field(None, pattern="^(timeseries|area|bar|stat|table|gauge|pie)$")
    title: Optional[str] = Field(None, max_length=100)
    config: Optional[Dict[str, Any]] = None
    grid_pos: Optional[Dict[str, Any]] = None
    data_source_id: Optional[UUID] = None
    query_config: Optional[Dict[str, Any]] = None


class PanelDataRequest(BaseModel):
    time_range: Optional[Dict[str, Any]] = None


class PanelResponse(PanelBase):
    id: UUID
    dashboard_id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PanelDataResponse(BaseModel):
    panel_id: UUID
    panel_type: str
    data: Dict[str, Any]
    time_range: Optional[Dict[str, Any]] = None
