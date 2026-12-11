"""Ensure API data source columns exist (idempotent repair)

Revision ID: 9d4e2f8a1b6c
Revises: c7eb1e8bc488
Create Date: 2026-12-11

Some deployments have alembic_version at c7eb1e8bc488 while the
data_sources table is missing the API columns (e.g. tables created
via create_all from an older model, then stamped). `alembic upgrade
head` was therefore a no-op and the app selected non-existent
columns. This migration adds any missing API columns and drops
legacy columns if still present, converging the schema with the
model regardless of how it got out of sync.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '9d4e2f8a1b6c'
down_revision: Union[str, None] = 'c7eb1e8bc488'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

API_COLUMNS = {
    'api_url': sa.Column('api_url', sa.String(), nullable=True),
    'api_method': sa.Column('api_method', sa.String(length=10), nullable=True),
    'api_headers_encrypted': sa.Column(
        'api_headers_encrypted', postgresql.JSONB(astext_type=sa.Text()), nullable=True
    ),
    'api_key_encrypted': sa.Column('api_key_encrypted', sa.String(), nullable=True),
    'api_key_location': sa.Column('api_key_location', sa.String(length=20), nullable=True),
    'api_records_path': sa.Column('api_records_path', sa.String(length=200), nullable=True),
}

LEGACY_COLUMNS = (
    'refresh_interval',
    'api_config',
    'last_error',
    'last_fetched_at',
    'consecutive_failures',
    'retention_days',
)


def _existing_columns() -> set[str] | None:
    """Column names of data_sources, or None if the table does not exist."""
    inspector = sa.inspect(op.get_bind())
    if 'data_sources' not in inspector.get_table_names():
        return None
    return {column['name'] for column in inspector.get_columns('data_sources')}


def upgrade() -> None:
    existing = _existing_columns()
    if existing is None:
        return
    for name, column in API_COLUMNS.items():
        if name not in existing:
            op.add_column('data_sources', column)
    for name in LEGACY_COLUMNS:
        if name in existing:
            op.drop_column('data_sources', name)


def downgrade() -> None:
    # Repair migration: intentionally irreversible. The previous revision
    # (c7eb1e8bc488) already expects these columns to exist, so there is
    # no meaningful schema to return to. Use c7eb1e8bc488's downgrade if
    # the API columns must be removed entirely.
    pass
