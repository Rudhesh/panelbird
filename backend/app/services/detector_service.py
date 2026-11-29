import re
from typing import Any, Dict, List, Optional


TIME_PATTERNS = [
    re.compile(r"time", re.IGNORECASE),
    re.compile(r"date", re.IGNORECASE),
    re.compile(r"^dt$", re.IGNORECASE),
    re.compile(r"created", re.IGNORECASE),
    re.compile(r"updated", re.IGNORECASE),
    re.compile(r"timestamp", re.IGNORECASE),
    re.compile(r"day", re.IGNORECASE),
    re.compile(r"month", re.IGNORECASE),
    re.compile(r"year", re.IGNORECASE),
]

METRIC_PATTERNS = [
    re.compile(r"sales", re.IGNORECASE),
    re.compile(r"revenue", re.IGNORECASE),
    re.compile(r"profit", re.IGNORECASE),
    re.compile(r"amount", re.IGNORECASE),
    re.compile(r"price", re.IGNORECASE),
    re.compile(r"cost", re.IGNORECASE),
    re.compile(r"total", re.IGNORECASE),
    re.compile(r"value", re.IGNORECASE),
    re.compile(r"count", re.IGNORECASE),
    re.compile(r"quantity", re.IGNORECASE),
    re.compile(r"rate", re.IGNORECASE),
    re.compile(r"score", re.IGNORECASE),
]


def detect_columns(columns: List[Dict[str, str]], sample_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Analyze columns and sample data to categorize them into:
    - time_column: primary datetime field
    - metric_columns: numeric metric candidates (ordered by relevance)
    - category_columns: categorical grouping candidates
    """
    time_column: Optional[str] = None
    metric_candidates: List[str] = []
    category_candidates: List[str] = []

    for col in columns:
        col_name = col.get("name", "")
        col_type = col.get("type", "").lower()

        # Check time patterns
        is_time = any(p.search(col_name) for p in TIME_PATTERNS)
        if not is_time and sample_data:
            # Test sample values for datetime format
            sample_val = str(sample_data[0].get(col_name, ""))
            if len(sample_val) >= 8 and any(char in sample_val for char in ["-", "/", "T"]):
                try:
                    # Try to parse as datetime - simple validation
                    import datetime
                    datetime.datetime.fromisoformat(sample_val.replace("Z", "+00:00"))
                    is_time = True
                except Exception:
                    pass

        if is_time and not time_column:
            time_column = col_name
            continue

        # Check numeric types
        is_numeric = any(t in col_type for t in ["int", "float", "double", "decimal", "number", "int64", "float64"])
        if not is_numeric and sample_data:
            # Test if sample values can parse to float
            sample_vals = [sample_data[i].get(col_name) for i in range(min(3, len(sample_data)))]
            numeric_success = True
            for val in sample_vals:
                if val is None or val == "":
                    continue
                try:
                    float(val)
                except (ValueError, TypeError):
                    numeric_success = False
                    break
            if numeric_success and sample_vals:
                is_numeric = True

        # Avoid classifying 'id' or 'uuid' as a useful metric
        if is_numeric:
            if not re.search(r"(^id$|_id$|^uuid$)", col_name, re.IGNORECASE):
                # Prioritize high-signal business metric names
                has_metric_name = any(p.search(col_name) for p in METRIC_PATTERNS)
                if has_metric_name:
                    metric_candidates.insert(0, col_name)
                else:
                    metric_candidates.append(col_name)
        else:
            if not re.search(r"(^id$|_id$|^uuid$)", col_name, re.IGNORECASE):
                category_candidates.append(col_name)

    primary_metric = metric_candidates[0] if metric_candidates else None
    primary_category = category_candidates[0] if category_candidates else None

    return {
        "time_column": time_column,
        "metric_columns": metric_candidates,
        "primary_metric": primary_metric,
        "category_columns": category_candidates,
        "primary_category": primary_category,
    }


def generate_starter_panels(
    data_source_id: str,
    data_source_name: str,
    analysis: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Generate 4 ready-made starter panels based on auto-detected schema."""
    panels: List[Dict[str, Any]] = []
    primary_metric = analysis.get("primary_metric")
    time_col = analysis.get("time_column")
    category_col = analysis.get("primary_category")

    # 1. Big Number / Stat Panel (Top Left)
    metric_label = primary_metric.replace("_", " ").title() if primary_metric else "Total Rows"
    panels.append({
        "type": "stat",
        "title": f"Total {metric_label}",
        "grid_pos": {"x": 0, "y": 0, "w": 4, "h": 3, "minW": 2, "minH": 2},
        "config": {
            "unit": "",
            "prefix": "",
            "suffix": "",
            "color": "#10b981",
        },
        "data_source_id": data_source_id,
        "query_config": {
            "metric": primary_metric,
            "aggregation": "sum" if primary_metric else "count",
        },
    })

    # 2. Time-series Line / Area Chart (Top Right)
    if time_col and primary_metric:
        panels.append({
            "type": "timeseries",
            "title": f"{metric_label} over Time",
            "grid_pos": {"x": 4, "y": 0, "w": 8, "h": 6, "minW": 4, "minH": 3},
            "config": {
                "chart_type": "line",
                "show_area": True,
                "color": "#3b82f6",
            },
            "data_source_id": data_source_id,
            "query_config": {
                "x": time_col,
                "y": primary_metric,
                "aggregation": "sum",
                "is_timeseries": True,
                "limit": 500,
            },
        })
    elif category_col:
        panels.append({
            "type": "bar",
            "title": f"Count by {category_col.replace('_', ' ').title()}",
            "grid_pos": {"x": 4, "y": 0, "w": 8, "h": 6, "minW": 4, "minH": 3},
            "config": {
                "color": "#3b82f6",
            },
            "data_source_id": data_source_id,
            "query_config": {
                "x": category_col,
                "aggregation": "count",
                "limit": 20,
            },
        })

    # 3. Bar Chart (Middle Left / Bottom Left)
    if category_col and primary_metric:
        panels.append({
            "type": "bar",
            "title": f"{metric_label} by {category_col.replace('_', ' ').title()}",
            "grid_pos": {"x": 0, "y": 3, "w": 4, "h": 5, "minW": 3, "minH": 3},
            "config": {
                "color": "#8b5cf6",
                "orientation": "horizontal",
            },
            "data_source_id": data_source_id,
            "query_config": {
                "x": category_col,
                "y": primary_metric,
                "aggregation": "sum",
                "limit": 10,
            },
        })

    # 4. Data Table (Bottom full-width)
    panels.append({
        "type": "table",
        "title": f"{data_source_name} Records",
        "grid_pos": {"x": 0, "y": 8, "w": 12, "h": 6, "minW": 6, "minH": 3},
        "config": {
            "page_size": 10,
        },
        "data_source_id": data_source_id,
        "query_config": {
            "limit": 50,
        },
    })

    return panels