import io
import tempfile
from pathlib import Path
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

        # Last aggregation by category
        last_res = query_csv_data(temp_path, {"x": "category", "y": "value", "aggregation": "last"})
        series_map = {row["category"]: row["value"] for row in last_res["series"]}
        assert series_map["A"] == 20.0
        assert series_map["B"] == 30.0
    finally:
        Path(temp_path).unlink(missing_ok=True)


def test_query_csv_date_only_timeseries_and_time_range():
    with tempfile.NamedTemporaryFile(suffix=".csv", mode="w", delete=False) as f:
        f.write("date,sales,region\n2024-01-01,100,North\n2024-01-02,200,South\n2024-01-10,300,East\n")
        temp_path = f.name

    try:
        res = query_csv_data(
            temp_path,
            {"x": "date", "y": "sales", "aggregation": "sum", "is_timeseries": True},
        )
        assert len(res["series"]) == 3
        assert res["series"][0]["date"] == "2024-01-01T00:00:00Z"

        # Time range covering Jan 1 - Jan 3, 2024 UTC
        filtered = query_csv_data(
            temp_path,
            {"x": "date", "y": "sales", "aggregation": "sum", "is_timeseries": True},
            time_range={"start": 1704067200000, "end": 1704240000000},
        )
        assert len(filtered["series"]) == 2
    finally:
        Path(temp_path).unlink(missing_ok=True)
