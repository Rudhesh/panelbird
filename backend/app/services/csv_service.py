import io
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import polars as pl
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
    df = pl.read_csv(io.BytesIO(content))

    columns = [{"name": str(col), "type": str(df[col].dtype)} for col in df.columns]
    sample_data = df.head(5).to_dicts()

    def convert_types(obj: Any) -> Any:
        if hasattr(obj, "item"):
            return obj.item()
        elif isinstance(obj, dict):
            return {k: convert_types(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [convert_types(v) for v in obj]
        elif obj is None:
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

    df = pl.read_csv(path)

    limit = min(int(query_config.get("limit", 1000)), 10000)
    x_col = query_config.get("x")
    y_col = query_config.get("y") or query_config.get("metric")
    aggregation = query_config.get("aggregation", "sum").lower()

    if x_col and x_col in df.columns:
        # Aggregated query (for timeseries or bar charts)
        if y_col and y_col in df.columns:
            # Attempt to convert y_col to numeric if possible
            df = df.with_columns(pl.col(y_col).cast(pl.Float64, strict=False))

            # Check if x_col is a datetime string for timeseries sorting
            if query_config.get("is_timeseries", False):
                df = df.with_columns(pl.col(x_col).str.to_datetime(strict=False))
                df = df.drop_nulls(subset=[x_col, y_col])
                grouped = df.group_by(x_col).agg(
                    pl.col(y_col).sum() if aggregation == "sum" else
                    pl.col(y_col).mean() if aggregation in ("avg", "mean") else
                    pl.col(y_col).min() if aggregation == "min" else
                    pl.col(y_col).max() if aggregation == "max" else
                    pl.col(y_col).count()
                )
                grouped = grouped.sort(x_col).head(limit)
                # Format timestamps to ISO strings for JSON
                grouped = grouped.with_columns(
                    pl.col(x_col).dt.strftime("%Y-%m-%dT%H:%M:%SZ")
                )
            else:
                df = df.drop_nulls(subset=[x_col, y_col])
                grouped = df.group_by(x_col).agg(
                    pl.col(y_col).sum() if aggregation == "sum" else
                    pl.col(y_col).mean() if aggregation in ("avg", "mean") else
                    pl.col(y_col).min() if aggregation == "min" else
                    pl.col(y_col).max() if aggregation == "max" else
                    pl.col(y_col).count()
                )
                grouped = grouped.sort(y_col, descending=True).head(limit)

            records = grouped.to_dicts()
            return {
                "series": records,
                "x": x_col,
                "y": y_col,
                "count": len(records),
            }
        else:
            # Count aggregation by x_col
            counts = df.group_by(x_col).len().sort("len", descending=True).head(limit)
            counts = counts.rename({"len": "count"})
            return {
                "series": counts.to_dicts(),
                "x": x_col,
                "y": "count",
                "count": len(counts),
            }

    elif y_col and y_col in df.columns and aggregation:
        # Single stat aggregation (Big Number)
        df = df.with_columns(pl.col(y_col).cast(pl.Float64, strict=False))
        numeric_series = df.select(pl.col(y_col)).drop_nulls()

        if aggregation == "sum":
            val = numeric_series.select(pl.sum(y_col)).item()
        elif aggregation in ("avg", "mean"):
            val = numeric_series.select(pl.mean(y_col)).item()
        elif aggregation == "min":
            val = numeric_series.select(pl.min(y_col)).item()
        elif aggregation == "max":
            val = numeric_series.select(pl.max(y_col)).item()
        else:
            val = numeric_series.select(pl.count()).item()

        return {
            "value": round(float(val), 2) if val is not None else 0,
            "metric": y_col,
            "aggregation": aggregation,
        }

    # Raw table query
    table_df = df.head(limit)
    return {
        "columns": [str(c) for c in table_df.columns],
        "rows": table_df.to_dicts(),
        "total": len(df),
    }