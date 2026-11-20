import pytest
from app.services.detector_service import detect_columns, generate_starter_panels


def test_detect_columns_basic():
    columns = [
        {"name": "timestamp", "type": "object"},
        {"name": "sales", "type": "int64"},
        {"name": "category", "type": "object"},
        {"name": "id", "type": "int64"},
    ]
    sample_data = [
        {"timestamp": "2024-01-01T00:00:00Z", "sales": 150, "category": "Electronics", "id": 1},
        {"timestamp": "2024-01-02T00:00:00Z", "sales": 230, "category": "Furniture", "id": 2},
    ]

    result = detect_columns(columns, sample_data)

    assert result["time_column"] == "timestamp"
    assert result["primary_metric"] == "sales"
    assert result["primary_category"] == "category"
    assert "id" not in result["metric_columns"]


def test_generate_starter_panels():
    analysis = {
        "time_column": "timestamp",
        "primary_metric": "revenue",
        "metric_columns": ["revenue", "quantity"],
        "primary_category": "region",
        "category_columns": ["region"],
    }

    panels = generate_starter_panels("test-ds-id", "Sales Data", analysis)

    assert len(panels) == 4
    panel_types = [p["type"] for p in panels]
    assert "stat" in panel_types
    assert "timeseries" in panel_types
    assert "bar" in panel_types
    assert "table" in panel_types

    # Validate grid positions exist
    for p in panels:
        assert "x" in p["grid_pos"]
        assert "y" in p["grid_pos"]
        assert "w" in p["grid_pos"]
        assert "h" in p["grid_pos"]
