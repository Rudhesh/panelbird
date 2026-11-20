import io
import tempfile
from pathlib import Path
import pandas as pd
from app.services.csv_service import parse_csv_bytes, query_csv_data


def test_parse_csv_bytes():
    csv_content = b"timestamp,value,category\n2024-01-01T00:00:00Z,100,A\n2024-01-01T01:00:00Z,200,B\n"
    res = parse_csv_bytes(csv_content, "test.csv")

    assert res["filename"] == "test.csv"
    assert res["row_count"] == 2
    assert len(res["columns"]) == 3
    assert len(res["sample_data"]) == 2


def test_query_csv_aggregation():
    with tempfile.NamedTemporaryFile(suffix=".csv", mode="w", delete=False) as f:
        f.write("category,value\nA,10\nA,20\nB,30\n")
        temp_path = f.name

    try:
        # Group by category
        res = query_csv_data(temp_path, {"x": "category", "y": "value", "aggregation": "sum"})
        assert "series" in res
        assert len(res["series"]) == 2
        
        # Stat aggregation
        stat_res = query_csv_data(temp_path, {"metric": "value", "aggregation": "sum"})
        assert stat_res["value"] == 60.0
    finally:
        Path(temp_path).unlink(missing_ok=True)
