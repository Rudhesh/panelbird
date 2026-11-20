import io
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import pandas as pd
from app.core.config import get_settings

settings = get_settings()


def save_csv_content(content: bytes, filename: str) -> Tuple[str, str]:
    """Save CSV bytes to the uploads directory and return (file_id, full_file_path)."""
    upload_dir = settings.upload_path
    file_id = str(uuid.uuid4())
    safe_name = f"{file_id}_{Path(filename).name}"
    file_path = upload_dir / safe_name
    file_path.write_bytes(content)
    return file_id, str(file_path)


def parse_csv_bytes(content: bytes, filename: str) -> Dict[str, Any]:
    """Parse CSV content in-memory and return columns, sample rows, and metadata."""
    df = pd.read_csv(io.BytesIO(content))

    columns = [{"name": str(col), "type": str(df[col].dtype)} for col in df.columns]
    sample_data = df.head(5).to_dict(orient="records")

    def convert_types(obj: Any) -> Any:
        if hasattr(obj, "item"):
            return obj.item()
        elif isinstance(obj, dict):
            return {k: convert_types(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [convert_types(v) for v in obj]
        elif pd.isna(obj):
            return None
        return obj

    return {
        "filename": filename,
        "columns": convert_types(columns),
        "sample_data": convert_types(sample_data),
        "row_count": len(df),
        "delimiter": ",",
        "encoding": "utf-8",
    }


def query_csv_data(file_path: str, query_config: Dict[str, Any]) -> Dict[str, Any]:
    """Query a saved CSV file with filtering, grouping, or row limits."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"CSV file not found at {file_path}")

    df = pd.read_csv(path)

    limit = min(int(query_config.get("limit", 1000)), 10000)
    x_col = query_config.get("x")
    y_col = query_config.get("y") or query_config.get("metric")
    aggregation = query_config.get("aggregation", "sum").lower()

    if x_col and x_col in df.columns:
        # Aggregated query (for timeseries or bar charts)
        if y_col and y_col in df.columns:
            # Attempt to convert y_col to numeric if possible
            df[y_col] = pd.to_numeric(df[y_col], errors="coerce")
            
            # Check if x_col is a datetime string for timeseries sorting
            if query_config.get("is_timeseries", False):
                df[x_col] = pd.to_datetime(df[x_col], errors="coerce")
                df = df.dropna(subset=[x_col, y_col])
                grouped = df.groupby(x_col)[y_col].agg(aggregation).reset_index()
                grouped = grouped.sort_values(by=x_col).head(limit)
                # Format timestamps to ISO strings for JSON
                grouped[x_col] = grouped[x_col].dt.strftime("%Y-%m-%dT%H:%M:%SZ")
            else:
                df = df.dropna(subset=[x_col, y_col])
                grouped = df.groupby(x_col)[y_col].agg(aggregation).reset_index()
                grouped = grouped.sort_values(by=y_col, ascending=False).head(limit)

            records = grouped.to_dict(orient="records")
            return {
                "series": records,
                "x": x_col,
                "y": y_col,
                "count": len(records),
            }
        else:
            # Count aggregation by x_col
            counts = df[x_col].value_counts().head(limit).reset_index()
            counts.columns = [x_col, "count"]
            return {
                "series": counts.to_dict(orient="records"),
                "x": x_col,
                "y": "count",
                "count": len(counts),
            }

    elif y_col and y_col in df.columns and aggregation:
        # Single stat aggregation (Big Number)
        numeric_series = pd.to_numeric(df[y_col], errors="coerce").dropna()
        if aggregation == "sum":
            val = numeric_series.sum()
        elif aggregation == "avg" or aggregation == "mean":
            val = numeric_series.mean()
        elif aggregation == "min":
            val = numeric_series.min()
        elif aggregation == "max":
            val = numeric_series.max()
        else:
            val = len(numeric_series)

        return {
            "value": round(float(val), 2) if pd.notna(val) else 0,
            "metric": y_col,
            "aggregation": aggregation,
        }

    # Raw table query
    table_df = df.head(limit)
    return {
        "columns": [str(c) for c in table_df.columns],
        "rows": table_df.where(pd.notnull(table_df), None).to_dict(orient="records"),
        "total": len(df),
    }
