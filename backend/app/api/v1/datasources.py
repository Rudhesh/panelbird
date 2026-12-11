import os
import uuid
from datetime import datetime, timezone
from typing import Any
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
)
from app.schemas.autodetect import AutoDetectResponse
from app.services.csv_service import save_csv_content, parse_csv_bytes, query_csv_data, _to_json_safe
from app.services.detector_service import detect_columns, generate_starter_panels
from app.services.mongo_service import query_mongodb_data
from app.services.api_service import test_api_connection, fetch_api_data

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
    """Create a new data source (MongoDB, CSV, or API)."""
    # Validate based on type
    if data_source.type == "mongodb":
        if not data_source.mongo_uri or not data_source.mongo_database or not data_source.mongo_collection:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="MongoDB connection requires uri, database, and collection",
            )
        # Encrypt the MongoDB URI (contains credentials)
        encrypted_uri = encrypt_data(data_source.mongo_uri)
        encrypted_headers = None
        encrypted_api_key = None
    elif data_source.type == "csv":
        if not data_source.csv_config:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV data source requires csv_config from upload",
            )
        encrypted_uri = None
        encrypted_headers = None
        encrypted_api_key = None
    elif data_source.type == "api":
        if not data_source.api_url:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="API data source requires api_url",
            )
        encrypted_uri = None
        # Encrypt headers if provided
        encrypted_headers = None
        if data_source.api_headers:
            encrypted_headers = []
            for h in data_source.api_headers:
                if h.key and h.value:
                    encrypted_headers.append({
                        "key": h.key,
                        "value": encrypt_data(h.value),
                    })
        # Encrypt API key if provided
        encrypted_api_key = None
        if data_source.api_key:
            encrypted_api_key = encrypt_data(data_source.api_key)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid data source type. Must be 'mongodb', 'csv', or 'api'",
        )

    ds = DataSource(
        user_id=current_user.id,
        name=data_source.name,
        type=data_source.type,
        mongo_uri_encrypted=encrypted_uri,
        mongo_database=data_source.mongo_database,
        mongo_collection=data_source.mongo_collection,
        csv_config=data_source.csv_config,
        api_url=data_source.api_url,
        api_method=data_source.api_method,
        api_headers_encrypted=encrypted_headers,
        api_key_encrypted=encrypted_api_key,
        api_key_location=data_source.api_key_location,
        api_records_path=data_source.api_records_path,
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
    if data_source.api_url is not None:
        ds.api_url = data_source.api_url
    if data_source.api_method is not None:
        ds.api_method = data_source.api_method
    if data_source.api_headers is not None:
        encrypted_headers = []
        if data_source.api_headers:
            for h in data_source.api_headers:
                if h.key and h.value:
                    encrypted_headers.append({
                        "key": h.key,
                        "value": encrypt_data(h.value),
                    })
        ds.api_headers_encrypted = encrypted_headers or None
    if data_source.api_key is not None:
        ds.api_key_encrypted = encrypt_data(data_source.api_key) if data_source.api_key else None
    if data_source.api_key_location is not None:
        ds.api_key_location = data_source.api_key_location
    if data_source.api_records_path is not None:
        ds.api_records_path = data_source.api_records_path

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
        elif ds.type == "api":
            return await _test_api(ds)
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
    """Test CSV data source and return column info and sample rows."""
    if not ds.csv_config:
        return DataSourceTestResult(
            success=False,
            message="CSV config not found",
        )

    columns = ds.csv_config.get("columns", [])
    row_count = ds.csv_config.get("row_count", 0)
    sample_data = []
    file_path = ds.csv_config.get("file_path")
    if file_path and os.path.exists(file_path):
        try:
            df = pl.read_csv(file_path, n_rows=5)
            sample_data = _to_json_safe(df.to_dicts())
        except Exception:
            pass

    return DataSourceTestResult(
        success=True,
        message="CSV data source is valid",
        columns=columns,
        sample_data=sample_data,
        row_count=row_count,
    )


async def _test_api(ds: DataSource) -> DataSourceTestResult:
    """Test API data source and return schema info."""
    from app.services.api_service import test_api_connection

    try:
        result = await test_api_connection(
            api_url=ds.api_url or "",
            api_method=ds.api_method or "GET",
            api_headers=ds.api_headers_encrypted,  # Will be decrypted inside the function
            api_key=ds.api_key_encrypted,
            api_key_location=ds.api_key_location,
            api_records_path=ds.api_records_path,
        )
        return DataSourceTestResult(
            success=result["success"],
            message=result["message"],
            columns=result.get("columns"),
            sample_data=result.get("sample_data"),
            row_count=result.get("row_count"),
            response_time_ms=result.get("response_time_ms"),
        )
    except Exception as e:
        return DataSourceTestResult(
            success=False,
            message=f"API connection test failed: {str(e)}",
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
        elif ds.type == "api":
            # For API, just update the timestamp
            ds.last_synced_at = datetime.now(timezone.utc)
            await db.commit()

            return DataSourceSyncResult(
                success=True,
                message="API data source synced (metadata updated)",
                rows_synced=0,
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
                import polars as pl
                df = pl.read_csv(file_path, n_rows=5)
                sample_data = df.to_dicts()
            except Exception:
                pass
    elif ds.type == "mongodb":
        from motor.motor_asyncio import AsyncIOMotorClient
        uri = decrypt_data(ds.mongo_uri_encrypted)
        client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
        try:
            if ds.mongo_database and ds.mongo_collection:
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
    elif ds.type == "api":
        # For API data source, test connection to get schema
        from app.services.api_service import test_api_connection

        try:
            result = await test_api_connection(
                api_url=ds.api_url or "",
                api_method=ds.api_method or "GET",
                api_headers=ds.api_headers_encrypted,
                api_key=ds.api_key_encrypted,
                api_key_location=ds.api_key_location,
                api_records_path=ds.api_records_path,
            )
            if result["success"]:
                columns = result.get("columns", [])
                sample_data = result.get("sample_data", [])
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Failed to inspect API schema: {result['message']}",
                )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to inspect API schema: {str(e)}",
            )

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
        columns: list[dict[str, str]] = []
        data: dict[str, Any] = {}
        row_count = 0

        is_timeseries = (
            request.is_timeseries
            if request.is_timeseries is not None
            else (request.panel_type in ("timeseries", "area") if request.panel_type else False)
        )
        query_config = {
            "x": request.x_column,
            "y": request.y_columns[0] if request.y_columns else None,
            "aggregation": request.aggregation,
            "limit": request.limit,
            "panel_type": request.panel_type,
            "is_timeseries": is_timeseries,
        }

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

            columns = ds.csv_config.get("columns", [])
            data = query_csv_data(file_path, query_config, time_range=request.time_range)
            if "series" in data and isinstance(data["series"], list):
                row_count = len(data["series"])
            elif "rows" in data and isinstance(data["rows"], list):
                row_count = len(data["rows"])
            else:
                row_count = 1 if data else 0

        elif ds.type == "mongodb":
            data, columns, row_count = await query_mongodb_data(
                ds, query_config, time_range=request.time_range
            )

        elif ds.type == "api":
            # For API data source, fetch data
            records, columns, row_count = await fetch_api_data(ds, time_range=request.time_range)
            # Convert records into frontend-expected format: {series: [...], x: "...", y: "..."}
            # Get x_column and y_column from query_config (same as panel endpoint)
            x_col = request.x_column
            y_col = request.y_columns[0] if request.y_columns else None
            data = {
                "series": records,
                "x": x_col,
                "y": y_col,
            }

        return DataSourceQueryResponse(
            success=True,
            data=data,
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
