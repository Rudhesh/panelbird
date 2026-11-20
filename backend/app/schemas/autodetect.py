from uuid import UUID
from typing import Optional, List, Dict, Any
from pydantic import BaseModel


class AutoDetectResponse(BaseModel):
    data_source_id: UUID
    time_column: Optional[str] = None
    metric_columns: List[str] = []
    primary_metric: Optional[str] = None
    category_columns: List[str] = []
    primary_category: Optional[str] = None
    suggested_panels: List[Dict[str, Any]] = []


class StarterDashboardRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
