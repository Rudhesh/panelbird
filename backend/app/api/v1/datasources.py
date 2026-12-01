import os
import uuid
from typing import List, Optional, Any
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
import polars as pl

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import encrypt_data, decrypt_data
from app.models.user import User
from app.models.data_source import DataSource
from app.schemas.datasource import (
    DataSourceCreate,
    DataSourceUpdate,
    DataSourceResponse,
    DataSourceListResponse,
    DataSourceTestResult,
    DataSourceSyncResult,
    CSVUploadResponse,
    DataSourceQueryRequest,
    DataSourceQueryResponse,
    ColumnInfo,
)
from app.schemas.autodetect import AutoDetectResponse
from app.services.csv_service import save_csv_content, parse_csv_bytes
from app.services.detector_service import detect_columns, generate_starter_panels
from app.services.csv_service import query_csv_data

router = APIRouter()


@router.post("/csv/upload", response_model=CSVUploadResponse)
async def upload_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Upload and parse a CSV file, returning column info and sample data."""
    if not file.filename or not file.filename.endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be a CSV file",
        )

    # Read file content
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:  # 50 MB limit
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds 50 MB limit",
        )

    try:
        # Save file to disk
        file_id, file_path = save_csv_content(content, file.filename)

        # Parse CSV metadata
        parsed = parse_csv_bytes(content, file.filename)
        columns = parsed["columns"]
        sample_data = parsed["sample_data"]
        row_count = parsed["row_count"]

        # Create CSV config for storage
        csv_config = {
            "file_id": file_id,
            "file_path": file_path,
            "filename": file.filename,
            "columns": columns,
            "row_count": row_count,
            "delimiter": ",",
            "encoding": "utf-8",
        }

        return CSVUploadResponse(
            success=True,
            message="CSV uploaded and parsed successfully",
            columns=columns,
            sample_data=sample_data,
            row_count=row_count,
            csv_config=csv_config,
        )
    except pl.exceptions.ComputeError as e:
        if "EmptyDataError" in str(type(e)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV file is empty",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to parse CSV: {str(e)}",
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process CSV: {str(e)}",
        )


@router.post("", response_model=DataSourceResponse, status_code=status.HTTP_201_CREATED)
async def create_data_source(
    data_source: DataSourceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new data source (MongoDB or CSV)."""
    # Validate based on type
    if data_source.type == "mongodb":
        if not data_source.mongo_uri or not data_source.mongo_database or not data_source.mongo_collection:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="MongoDB connection requires uri, database, and collection",
            )
        # Encrypt the MongoDB URI (contains credentials)
        encrypted_uri = encrypt_data(data_source.mongo_uri)
    elif data_source.type == "csv":
        if not data_source.csv_config:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV data source requires csv_config from upload",
            )
        encrypted_uri = None
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid data source type. Must be 'mongodb' or 'csv'",
        )

    ds = DataSource(
        user_id=current_user.id,
        name=data_source.name,
        type=data_source.type,
        mongo_uri_encrypted=encrypted_uri,
        mongo_database=data_source.mongo_database,
        mongo_collection=data_source.mongo_collection,
        csv_config=data_source.csv_config,
        is_active=True,
    )

    db.add(ds)
    await db.commit()
    await db.refresh(ds)

    return DataSourceResponse.model_validate(ds)


@router.get("", response_model=DataSourceListResponse)
async def list_data_sources(
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all data sources for the current user."""
    query = select(DataSource).where(DataSource.user_id == current_user.id)
    count_query = select(func.count()).select_from(query.subquery())

    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    result = await db.execute(query.offset(skip).limit(limit).order_by(DataSource.created_at.desc()))
    data_sources = result.scalars().all()

    return DataSourceListResponse(
        data_sources=[DataSourceResponse.model_validate(ds) for ds in data_sources],
        total=total,
    )


@router.get("/{ds_id}", response_model=DataSourceResponse)
async def get_data_source(
    ds_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a specific data source by ID."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    return DataSourceResponse.model_validate(ds)


@router.patch("/{ds_id}", response_model=DataSourceResponse)
async def update_data_source(
    ds_id: uuid.UUID,
    data_source: DataSourceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a data source."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    if data_source.name is not None:
        ds.name = data_source.name
    if data_source.mongo_database is not None:
        ds.mongo_database = data_source.mongo_database
    if data_source.mongo_collection is not None:
        ds.mongo_collection = data_source.mongo_collection
    if data_source.csv_config is not None:
        ds.csv_config = data_source.csv_config
    if data_source.mongo_uri is not None:
        ds.mongo_uri_encrypted = encrypt_data(data_source.mongo_uri)

    ds.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ds)

    return DataSourceResponse.model_validate(ds)


@router.delete("/{ds_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_data_source(
    ds_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a data source."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    await db.delete(ds)
    await db.commit()


@router.post("/{ds_id}/test", response_model=DataSourceTestResult)
async def test_data_source(
    ds_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Test a data source connection and return column info."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    try:
        if ds.type == "mongodb":
            return await _test_mongodb(ds)
        elif ds.type == "csv":
            return await _test_csv(ds)
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unknown data source type",
            )
    except Exception as e:
        return DataSourceTestResult(
            success=False,
            message=f"Connection test failed: {str(e)}",
        )


async def _test_mongodb(ds: DataSource) -> DataSourceTestResult:
    """Test MongoDB connection and get schema info."""
    from motor.motor_asyncio import AsyncIOMotorClient

    if not ds.mongo_uri_encrypted:
        return DataSourceTestResult(
            success=False,
            message="MongoDB URI not configured",
        )

    uri = decrypt_data(ds.mongo_uri_encrypted)
    client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)

    try:
        # Test connection
        await client.admin.command("ping")

        db = client[ds.mongo_database or ""]
        collection = db[ds.mongo_collection or ""]

        # Get sample document
        sample_doc = await collection.find_one({})
        if not sample_doc:
            return DataSourceTestResult(
                success=True,
                message="Connected successfully (collection is empty)",
                columns=[],
                sample_data=[],
                row_count=0,
            )

        # Get column info from sample
        columns = []
        for key, value in sample_doc.items():
            if key != "_id":
                columns.append({
                    "name": key,
                    "type": type(value).__name__,
                })

        # Get count
        count = await collection.count_documents({})

        # Get sample data (limit 5)
        cursor = collection.find({}).limit(5)
        sample_data = []
        async for doc in cursor:
            doc["_id"] = str(doc["_id"])
            sample_data.append(doc)

        return DataSourceTestResult(
            success=True,
            message="Connected successfully",
            columns=columns,
            sample_data=sample_data,
            row_count=count,
        )
    except Exception as e:
        return DataSourceTestResult(
            success=False,
            message=f"MongoDB connection failed: {str(e)}",
        )
    finally:
        client.close()


async def _test_csv(ds: DataSource) -> DataSourceTestResult:
    """Test CSV data source and return column info."""
    if not ds.csv_config:
        return DataSourceTestResult(
            success=False,
            message="CSV config not found",
        )

    columns = ds.csv_config.get("columns", [])
    row_count = ds.csv_config.get("row_count", 0)

    return DataSourceTestResult(
        success=True,
        message="CSV data source is valid",
        columns=columns,
        sample_data=[],  # CSV data not stored in DB
        row_count=row_count,
    )


@router.post("/{ds_id}/sync", response_model=DataSourceSyncResult)
async def sync_data_source(
    ds_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Sync data from source (for MongoDB, fetch latest count; for CSV, no-op)."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    try:
        if ds.type == "mongodb":
            from motor.motor_asyncio import AsyncIOMotorClient

            if not ds.mongo_uri_encrypted:
                return DataSourceSyncResult(
                    success=False,
                    message="MongoDB URI not configured",
                    rows_synced=0,
                )

            uri = decrypt_data(ds.mongo_uri_encrypted)
            client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)

            try:
                db_mongo = client[ds.mongo_database or ""]
                collection = db_mongo[ds.mongo_collection or ""]
                count = await collection.count_documents({})

                ds.row_count = count
                ds.last_synced_at = datetime.now(timezone.utc)
                await db.commit()

                return DataSourceSyncResult(
                    success=True,
                    message=f"Synced successfully. {count} rows found.",
                    rows_synced=count,
                )
            finally:
                client.close()
        elif ds.type == "csv":
            # For CSV, just update the timestamp
            ds.last_synced_at = datetime.now(timezone.utc)
            await db.commit()

            return DataSourceSyncResult(
                success=True,
                message="CSV data source synced (no-op)",
                rows_synced=ds.row_count or 0,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unknown data source type",
            )
    except Exception as e:
        return DataSourceSyncResult(
            success=False,
            message=f"Sync failed: {str(e)}",
            rows_synced=0,
        )


@router.post("/{ds_id}/auto-detect", response_model=AutoDetectResponse)
async def auto_detect_data_source(
    ds_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Analyze the schema of a data source and generate starter panel recommendations."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    columns = []
    sample_data = []

    if ds.type == "csv" and ds.csv_config:
        columns = ds.csv_config.get("columns", [])
        # If file_path exists, read sample data from file
        file_path = ds.csv_config.get("file_path")
        if file_path and os.path.exists(file_path):
            try:
                df = pl.read_csv(file_path, n_rows=5)
                sample_data = df.to_dicts()
            except Exception:
                pass
    elif ds.type == "mongodb":
        from motor.motor_asyncio import AsyncIOMotorClient
        uri = decrypt_data(ds.mongo_uri_encrypted)
        client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
        try:
            db_mongo = client[ds.mongo_database]
            col = db_mongo[ds.mongo_collection]
            cursor = col.find({}).limit(5)
            async for doc in cursor:
                doc["_id"] = str(doc["_id"])
                sample_data.append(doc)
            if sample_data:
                for k, v in sample_data[0].items():
                    if k != "_id":
                        columns.append({"name": k, "type": type(v).__name__})
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to inspect MongoDB schema: {str(e)}",
            )
        finally:
            client.close()

    analysis = detect_columns(columns, sample_data)
    suggested_panels = generate_starter_panels(str(ds.id), ds.name, analysis)

    return AutoDetectResponse(
        data_source_id=ds.id,
        time_column=analysis["time_column"],
        metric_columns=analysis["metric_columns"],
        primary_metric=analysis["primary_metric"],
        category_columns=analysis["category_columns"],
        primary_category=analysis["primary_category"],
        suggested_panels=suggested_panels,
    )


@router.post("/{ds_id}/query", response_model=DataSourceQueryResponse)
async def query_data_source(
    ds_id: uuid.UUID,
    request: DataSourceQueryRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Query a data source directly for preview/editor (without creating a panel)."""
    result = await db.execute(
        select(DataSource).where(
            DataSource.id == ds_id,
            DataSource.user_id == current_user.id,
        )
    )
    ds = result.scalar_one_or_none()

    if not ds:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data source not found",
        )

    try:
        columns: list[ColumnInfo] = []
        sample_data: list[dict[str, Any]] = []
        data: dict[str, list[Any]] = {}
        row_count = 0

        if ds.type == "csv":
            if not ds.csv_config:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="CSV config not found",
                )

            file_path = ds.csv_config.get("file_path")
            if not file_path:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="CSV file location missing",
                )

            # Get columns from config
            columns = ds.csv_config.get("columns", [])

            # Build query config for csv_service
            query_config = {
                "x": request.x_column,
                "y": request.y_columns[0] if request.y_columns else None,
                "aggregation": request.aggregation,
                "limit": request.limit,
                "is_timeseries": True,
            }

            # Apply time range filter if provided
            if request.time_range and request.x_column:
                start_ms = request.time_range.get("start")
                end_ms = request.time_range.get("end")
                if start_ms is not None and end_ms is not None:
                    from datetime import datetime
                    start_dt = datetime.fromtimestamp(start_ms / 1000)
                    end_dt = datetime.fromtimestamp(end_ms / 1000)

                    # Filter CSV by time range
                    import tempfile
                    import os
                    with open(file_path, 'r') as f:
                        lines = f.readlines()
                    if len(lines) > 1:
                        header = lines[0].strip().split(',')
                        timestamp_idx = header.index(request.x_column) if request.x_column in header else 0
                        filtered_rows = []
                        for line in lines[1:]:
                            parts = line.strip().split(',')
                            if len(parts) > timestamp_idx:
                                try:
                                    row_dt = datetime.fromisoformat(parts[timestamp_idx].replace('Z', '+00:00'))
                                    if start_dt <= row_dt <= end_dt:
                                        filtered_rows.append(line)
                                except Exception:
                                    continue
                        if filtered_rows:
                            tmp_file = tempfile.NamedTemporaryFile(mode='w', suffix='.csv', delete=False)
                            tmp_file.write(lines[0])  # header
                            for line in filtered_rows:
                                tmp_file.write(line)
                            tmp_file.close()
                            data = query_csv_data(tmp_file.name, query_config)
                            os.unlink(tmp_file.name)
                        else:
                            data = query_csv_data(file_path, query_config)
                    else:
                        data = query_csv_data(file_path, query_config)
                else:
                    data = query_csv_data(file_path, query_config)
            else:
                data = query_csv_data(file_path, query_config)

            row_count = sum(len(v) for v in data.values() if isinstance(v, list))

        elif ds.type == "mongodb":
            from motor.motor_asyncio import AsyncIOMotorClient
            if not ds.mongo_uri_encrypted or not ds.mongo_database or not ds.mongo_collection:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="MongoDB configuration incomplete",
                )
            uri = decrypt_data(ds.mongo_uri_encrypted)
            client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
            try:
                db_mongo = client[ds.mongo_database]
                col = db_mongo[ds.mongo_collection]

                # Get column info from a sample document
                sample_doc = await col.find_one({})
                if sample_doc:
                    for key, value in sample_doc.items():
                        if key != "_id":
                            columns.append(ColumnInfo(name=key, type=type(value).__name__))

                # Build MongoDB query
                query = {}
                if request.time_range and request.x_column:
                    start_ms = request.time_range.get("start")
                    end_ms = request.time_range.get("end")
                    if start_ms is not None and end_ms is not None:
                        from datetime import datetime as dt_module
                        start_dt = dt_module.fromtimestamp(start_ms / 1000)
                        end_dt = dt_module.fromtimestamp(end_ms / 1000)
                        query[request.x_column] = {"$gte": start_dt, "$lte": end_dt}

                # Fetch data
                limit = min(request.limit, 10000)
                projection = {"_id": 0}
                if request.x_column:
                    projection[request.x_column] = 1
                if request.y_columns:
                    for y_col in request.y_columns:
                        projection[y_col] = 1

                cursor = col.find(query, projection).limit(limit)
                rows = await cursor.to_list(length=limit)

                # Transform to columnar format for charting
                if rows:
                    for key in rows[0].keys():
                        data[key] = [row.get(key) for row in rows]

                row_count = len(rows)
            finally:
                client.close()

        # Convert series data to columnar format for frontend
        columnar_data = {}
        if isinstance(data, dict) and "series" in data and isinstance(data["series"], list) and data["series"]:
            series = data["series"]
            if series and isinstance(series[0], dict):
                for key in series[0].keys():
                    columnar_data[key] = [row.get(key) for row in series]
        elif isinstance(data, dict) and data:
            # Already in columnar format or other dict format
            columnar_data = data

        return DataSourceQueryResponse(
            success=True,
            data=columnar_data,
            columns=columns,
            row_count=row_count,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to query data source: {str(e)}",
        )
