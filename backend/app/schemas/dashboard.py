from uuid import UUID
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field
from app.schemas.panel import PanelResponse, PanelCreate


class DashboardBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    is_default: bool = False
    layout: List[Dict[str, Any]] = Field(default_factory=list)


class DashboardCreate(DashboardBase):
    panels: Optional[List[PanelCreate]] = Field(default_factory=list)


class DashboardUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    is_default: Optional[bool] = None
    layout: Optional[List[Dict[str, Any]]] = None


class DashboardResponse(DashboardBase):
    id: UUID
    user_id: UUID
    panels: List[PanelResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DashboardListResponse(BaseModel):
    dashboards: List[DashboardResponse]
    total: int
