import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import DateTime, String, Boolean, func, ForeignKey, Integer
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class DataSource(Base):
    __tablename__ = "data_sources"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)  # 'csv', 'mongodb', 'api'

    # MongoDB config (encrypted URI)
    mongo_uri_encrypted: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    mongo_database: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mongo_collection: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # CSV config
    csv_config: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    # API (JSON) config
    api_url: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    api_method: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    api_headers_encrypted: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)
    api_key_encrypted: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    api_key_location: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # 'header' or 'query'
    api_records_path: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)

    # Metadata
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    row_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    user: Mapped["User"] = relationship(back_populates="data_sources")
    panels: Mapped[list["Panel"]] = relationship(back_populates="data_source")

    def __repr__(self) -> str:
        return f"<DataSource(id={self.id}, name={self.name}, type={self.type})>"