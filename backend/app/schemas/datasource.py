from pydantic import BaseModel, Field, HttpUrl
from typing import Optional, List, Dict, Any
from datetime import datetime
from uuid import UUID


class ColumnInfo(BaseModel):
    name: str
    type: str


class APIHeader(BaseModel):
    key: str
    value: str


class DataSourceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    type: str = Field(..., pattern="^(mongodb|csv|api)$")
    # MongoDB config
    mongo_uri: Optional[str] = None
    mongo_database: Optional[str] = None
    mongo_collection: Optional[str] = None
    # CSV config (stored as JSON after upload)
    csv_config: Optional[Dict[str, Any]] = None
    # API (JSON) config
    api_url: Optional[str] = None
    api_method: Optional[str] = Field(None, pattern="^(GET|POST)$")
    api_headers: Optional[List[APIHeader]] = None
    api_key: Optional[str] = None
    api_key_location: Optional[str] = Field(None, pattern="^(header|query)$")
    api_records_path: Optional[str] = None


class DataSourceUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    mongo_uri: Optional[str] = None
    mongo_database: Optional[str] = None
    mongo_collection: Optional[str] = None
    csv_config: Optional[Dict[str, Any]] = None
    # API (JSON) config
    api_url: Optional[str] = None
    api_method: Optional[str] = Field(None, pattern="^(GET|POST)$")
    api_headers: Optional[List[APIHeader]] = None
    api_key: Optional[str] = None
    api_key_location: Optional[str] = Field(None, pattern="^(header|query)$")
    api_records_path: Optional[str] = None


class DataSourceTestResult(BaseModel):
    success: bool
    message: str
    columns: Optional[List[Dict[str, str]]] = None
    sample_data: Optional[List[Dict[str, Any]]] = None
    row_count: Optional[int] = None
    response_time_ms: Optional[int] = None


class DataSourceSyncResult(BaseModel):
    success: bool
    message: str
    rows_synced: int


class DataSourceResponse(BaseModel):
    id: UUID
    name: str
    type: str
    # MongoDB config (encrypted fields not shown)
    mongo_database: Optional[str] = None
    mongo_collection: Optional[str] = None
    # CSV config
    csv_config: Optional[Dict[str, Any]] = None
    # API config (encrypted fields not shown, masked for display)
    api_url: Optional[str] = None
    api_method: Optional[str] = None
    api_headers: Optional[List[Dict[str, str]]] = None  # masked headers
    api_key_location: Optional[str] = None
    api_records_path: Optional[str] = None
    # Metadata
    is_active: bool
    last_synced_at: Optional[datetime] = None
    row_count: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DataSourceListResponse(BaseModel):
    data_sources: List[DataSourceResponse]
    total: int


class CSVUploadResponse(BaseModel):
    success: bool
    message: str
    columns: List[Dict[str, str]]
    sample_data: List[Dict[str, Any]]
    row_count: int
    csv_config: Dict[str, Any]


class DataSourceQueryRequest(BaseModel):
    x_column: Optional[str] = None
    y_columns: Optional[List[str]] = None
    aggregation: str = "avg"
    limit: int = 100
    time_range: Optional[Dict[str, Any]] = None
    panel_type: Optional[str] = None
    is_timeseries: Optional[bool] = None


class DataSourceQueryResponse(BaseModel):
    success: bool
    data: Dict[str, Any]
    columns: List[Dict[str, str]]
    row_count: int