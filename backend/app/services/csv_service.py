import io
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import polars as pl
from app.core.config import get_settings

settings = get_settings()


def _to_json_safe(obj: Any) -> Any:
    """Convert Polars / Python date/scalar values into JSON-serializable primitives."""
    if isinstance(obj, datetime):
        if obj.tzinfo is None:
            return obj.strftime("%Y-%m-%dT%H:%M:%SZ")
        return obj.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if hasattr(obj, "isoformat") and not isinstance(obj, str):
        return obj.isoformat()
    if hasattr(obj, "item"):
        return obj.item()
    if isinstance(obj, dict):
        return {str(k): _to_json_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_json_safe(v) for v in obj]
    return obj


def _parse_datetime_expr(col_name: str, dtype: pl.DataType) -> pl.Expr:
    """Build a Polars expression that parhes strings/dates/datetimes to naive UTC Datetime."""
    col = pl.col(col_name)
    if isinstance(dtype, pl.Datetime):
        if dtype.time_zone is not None:
            return col.dt.convert_time_zone("UTC").dt.replace_time_zone(None)
        return col
    if dtype == pl.Date:
        return col.cast(pl.Datetime)
    if dtype in (pl.Int64, pl.Int32, pl.Float64, pl.Float32):
        # Heuristic: epoch milliseconds vs seconds
        return pl.when(col > 1e12).then(
            pl.from_epoch(col.cast(pl.Int64), time_unit="ms")
        ).otherwise(
            pl.from_epoch(col.cast(pl.Int64), time_unit="s")
        )
    # String / Utf8: try various datetime formats using strptime with when-then chain
    # (pl.coalesce doesn't work with mixed strict/non-strict strptime formats)
    as_str = col.cast(pl.String, strict=False)
    # Try ISO 8601 with 'Z' suffix (e.g., "2024-01-01T10:00:00Z")
    dt_z = as_str.str.strptime(pl.Datetime, format="%Y-%m-%dT%H:%M:%SZ", strict=False)
    # Try ISO datetime with timezone offset and colon (e.g., "2024-01-01T10:00:00+00:00")
    dt_tz_offset_colon = as_str.str.strptime(pl.Datetime, format="%Y-%m-%dT%H:%M:%S%:z", strict=False).dt.convert_time_zone("UTC").dt.replace_time_zone(None)
    # Try ISO datetime with timezone offset without colon (e.g., "2024-01-01T10:00:00+0000")
    dt_tz_offset = as_str.str.strptime(pl.Datetime, format="%Y-%m-%dT%H:%M:%S%z", strict=False).dt.convert_time_zone("UTC").dt.replace_time_zone(None)
    # Try naive datetime with T separator (e.g., "2024-01-01T10:00:00")
    dt_naive = as_str.str.strptime(pl.Datetime, format="%Y-%m-%dT%H:%M:%S", strict=False)
    # Try datetime with space separator (e.g., "2024-01-01 10:00:00")
    dt_space = as_str.str.strptime(pl.Datetime, format="%Y-%m-%d %H:%M:%S", strict=False)
    # Try date-only
    d_only = as_str.str.strptime(pl.Date, format="%Y-%m-%d", strict=False).cast(pl.Datetime)
    return (
        pl.when(dt_z.is_not_null())
        .then(dt_z)
        .when(dt_tz_offset_colon.is_not_null())
        .then(dt_tz_offset_colon)
        .when(dt_tz_offset.is_not_null())
        .then(dt_tz_offset)
        .when(dt_naive.is_not_null())
        .then(dt_naive)
        .when(dt_space.is_not_null())
        .then(dt_space)
        .otherwise(d_only)
    )


def _agg_expr(y_col: str, aggregation: str) -> pl.Expr:
    """Return the Polars aggregation expression for a metric column."""
    col = pl.col(y_col)
    if aggregation == "sum":
        return col.sum()
    if aggregation in ("avg", "mean"):
        return col.mean()
    if aggregation == "min":
        return col.min()
    if aggregation == "max":
        return col.max()
    if aggregation == "last":
        return col.drop_nulls().last()
    return col.count()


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

    return {
        "filename": filename,
        "columns": _to_json_safe(columns),
        "sample_data": _to_json_safe(sample_data),
        "row_count": len(df),
        "delimiter": ",",
        "encoding": "utf-8",
    }


def query_dataframe(
    df: pl.DataFrame,
    query_config: Dict[str, Any],
    time_range: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Execute filtering, grouping, aggregation, or table slicing on a Polars DataFrame."""
    limit = min(max(int(query_config.get("limit", 1000)), 1), 10000)
    x_col = query_config.get("x") or None
    y_col = query_config.get("y") or query_config.get("metric") or None
    aggregation = str(query_config.get("aggregation") or "sum").lower()
    panel_type = str(query_config.get("panel_type") or "").lower()

    # Optional time-range filter (in UTC-naive milliseconds)
    if time_range:
        start_ms = time_range.get("start")
        end_ms = time_range.get("end")
        if start_ms is not None and end_ms is not None:
            time_col = (
                x_col
                if (x_col and x_col in df.columns)
                else next(
                    (c for c in ("timestamp", "date", "created_at", "time") if c in df.columns),
                    None,
                )
            )
            if time_col:
                start_dt = datetime.fromtimestamp(float(start_ms) / 1000.0, tz=timezone.utc).replace(tzinfo=None)
                end_dt = datetime.fromtimestamp(float(end_ms) / 1000.0, tz=timezone.utc).replace(tzinfo=None)
                parsed_col = _parse_datetime_expr(time_col, df[time_col].dtype)
                df = (
                    df.with_columns(parsed_col.alias("__pb_ts"))
                    .filter(
                        pl.col("__pb_ts").is_not_null()
                        & (pl.col("__pb_ts") >= start_dt)
                        & (pl.col("__pb_ts") <= end_dt)
                    )
                    .drop("__pb_ts")
                )

    # Explicit table mode
    if panel_type == "table":
        table_df = df.head(limit)
        return {
            "columns": [str(c) for c in table_df.columns],
            "rows": _to_json_safe(table_df.to_dicts()),
            "total": len(df),
        }

    # Explicit scalar mode (stat / gauge) or no X column with metric/count
    if panel_type in ("stat", "gauge") or (not x_col and (y_col or aggregation == "count")):
        if y_col and y_col in df.columns:
            if aggregation == "count":
                val = df.select(pl.col(y_col).drop_nulls().count()).item()
            else:
                numeric_df = df.with_columns(
                    pl.col(y_col).cast(pl.Float64, strict=False)
                ).select(pl.col(y_col)).drop_nulls()
                if len(numeric_df) == 0:
                    val = 0
                elif aggregation == "sum":
                    val = numeric_df.select(pl.sum(y_col)).item()
                elif aggregation in ("avg", "mean"):
                    val = numeric_df.select(pl.mean(y_col)).item()
                elif aggregation == "min":
                    val = numeric_df.select(pl.min(y_col)).item()
                elif aggregation == "max":
                    val = numeric_df.select(pl.max(y_col)).item()
                elif aggregation == "last":
                    val = numeric_df.select(pl.col(y_col).last()).item()
                else:
                    val = numeric_df.select(pl.len()).item()

            return {
                "value": round(float(val), 2) if val is not None else 0,
                "metric": y_col,
                "aggregation": aggregation,
            }

        # Count all rows when no metric column is selected
        return {
            "value": int(len(df)),
            "metric": y_col or "rows",
            "aggregation": "count",
        }

    # Grouped / series mode (timeseries, area, bar, pie)
    if x_col and x_col in df.columns:
        is_timeseries = bool(query_config.get("is_timeseries", False)) or panel_type in ("timeseries", "area")

        if y_col and y_col in df.columns and aggregation != "count":
            work_df = df.with_columns(pl.col(y_col).cast(pl.Float64, strict=False))

            if is_timeseries:
                work_df = work_df.with_columns(
                    _parse_datetime_expr(x_col, work_df[x_col].dtype).alias(x_col)
                )
                work_df = work_df.drop_nulls(subset=[x_col, y_col])
                if len(work_df) == 0:
                    return {"series": [], "x": x_col, "y": y_col, "count": 0}
                grouped = (
                    work_df.group_by(x_col)
                    .agg(_agg_expr(y_col, aggregation))
                    .sort(x_col)
                    .head(limit)
                    .with_columns(pl.col(x_col).dt.strftime("%Y-%m-%dT%H:%M:%SZ"))
                )
            else:
                work_df = work_df.drop_nulls(subset=[x_col, y_col])
                if len(work_df) == 0:
                    return {"series": [], "x": x_col, "y": y_col, "count": 0}
                grouped = (
                    work_df.group_by(x_col)
                    .agg(_agg_expr(y_col, aggregation))
                    .sort(y_col, descending=True)
                    .head(limit)
                )

            records = _to_json_safe(grouped.to_dicts())
            return {
                "series": records,
                "x": x_col,
                "y": y_col,
                "count": len(records),
            }

        # Count aggregation by x_col
        work_df = df.drop_nulls(subset=[x_col])
        if is_timeseries:
            work_df = work_df.with_columns(
                _parse_datetime_expr(x_col, work_df[x_col].dtype).alias(x_col)
            ).drop_nulls(subset=[x_col])
            counts = (
                work_df.group_by(x_col)
                .len()
                .sort(x_col)
                .head(limit)
                .with_columns(pl.col(x_col).dt.strftime("%Y-%m-%dT%H:%M:%SZ"))
                .rename({"len": "count"})
            )
        else:
            counts = (
                work_df.group_by(x_col)
                .len()
                .sort("len", descending=True)
                .head(limit)
                .rename({"len": "count"})
            )
        records = _to_json_safe(counts.to_dicts())
        return {
            "series": records,
            "x": x_col,
            "y": "count",
            "count": len(records),
        }

    # Fallback raw table query
    table_df = df.head(limit)
    return {
        "columns": [str(c) for c in table_df.columns],
        "rows": _to_json_safe(table_df.to_dicts()),
        "total": len(df),
    }


def query_csv_data(
    file_path: str,
    query_config: Dict[str, Any],
    time_range: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Query a saved CSV file with filtering, grouping, or row limits."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"CSV file not found at {file_path}")

    df = pl.read_csv(path)
    return query_dataframe(df, query_config, time_range=time_range)
