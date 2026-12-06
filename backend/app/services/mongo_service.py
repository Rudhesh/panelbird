from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
import polars as pl
from app.core.security import decrypt_data
from app.models.data_source import DataSource
from app.services.csv_service import query_dataframe


def _sanitize_mongo_value(val: Any) -> Any:
    """Convert BSON / nested values into Polars-friendly primitives."""
    if val is None or isinstance(val, (bool, int, float, str, datetime)):
        return val
    if hasattr(val, "to_decimal"):
        return float(val.to_decimal())
    if isinstance(val, (dict, list)):
        return str(val)
    return str(val)


async def query_mongodb_data(
    ds: DataSource,
    query_config: Dict[str, Any],
    time_range: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, str]], int]:
    """
    Execute a read-only MongoDB query and format the result identically to CSV queries.
    Returns (formatted_data, columns, raw_row_count).
    """
    from motor.motor_asyncio import AsyncIOMotorClient

    if not ds.mongo_uri_encrypted or not ds.mongo_database or not ds.mongo_collection:
        raise ValueError("MongoDB configuration incomplete")

    uri = decrypt_data(ds.mongo_uri_encrypted)
    client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)

    try:
        db_mongo = client[ds.mongo_database]
        col = db_mongo[ds.mongo_collection]

        # Build projection (only requested columns if specified, always exclude _id)
        x_col = query_config.get("x")
        y_col = query_config.get("y") or query_config.get("metric")
        panel_type = str(query_config.get("panel_type") or "").lower()

        projection: Dict[str, int] = {"_id": 0}
        if panel_type != "table" and (x_col or y_col):
            if x_col:
                projection[x_col] = 1
            if y_col:
                projection[y_col] = 1

        # Fetch up to 10,000 rows for safe in-memory Polars aggregation & time filtering
        fetch_limit = min(max(int(query_config.get("limit", 1000)), 1), 10000)
        cursor = col.find({}, projection).limit(10000 if (x_col or y_col) else fetch_limit)
        raw_rows = await cursor.to_list(length=10000)

        columns: List[Dict[str, str]] = []
        if raw_rows:
            for key, value in raw_rows[0].items():
                columns.append({"name": str(key), "type": type(value).__name__})

        if not raw_rows:
            if panel_type in ("stat", "gauge"):
                return {"value": 0, "metric": y_col or "rows", "aggregation": query_config.get("aggregation", "count")}, columns, 0
            if panel_type == "table":
                return {"columns": [], "rows": [], "total": 0}, columns, 0
            return {"series": [], "x": x_col, "y": y_col or "count", "count": 0}, columns, 0

        rows = [
            {str(k): _sanitize_mongo_value(v) for k, v in doc.items()}
            for doc in raw_rows
        ]
        df = pl.DataFrame(rows, infer_schema_length=len(rows))
        formatted = query_dataframe(df, query_config, time_range=time_range)
        return formatted, columns, len(rows)
    finally:
        client.close()
