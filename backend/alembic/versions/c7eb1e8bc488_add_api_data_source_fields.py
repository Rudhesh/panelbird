"""Add API data source fields

Revision ID: c7eb1e8bc488
Revises: b841a7677b29
Create Date: 2026-12-09 02:11:58.295048

Made idempotent for the same reason as b841a7677b29: on databases
provisioned by create_all with an empty/stale alembic_version this
migration replays against tables that may already have (or still
lack) the API columns and legacy columns.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'c7eb1e8bc488'
down_revision: Union[str, None] = 'b841a7677b29'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ADD_COLUMNS = {
    'api_url': sa.Column('api_url', sa.String(), nullable=True),
    'api_method': sa.Column('api_method', sa.String(length=10), nullable=True),
    'api_headers_encrypted': sa.Column(
        'api_headers_encrypted', postgresql.JSONB(astext_type=sa.Text()), nullable=True
    ),
    'api_key_encrypted': sa.Column('api_key_encrypted', sa.String(), nullable=True),
    'api_key_location': sa.Column('api_key_location', sa.String(length=20), nullable=True),
    'api_records_path': sa.Column('api_records_path', sa.String(length=200), nullable=True),
}

DROP_COLUMNS = (
    'refresh_interval',
    'api_config',
    'last_error',
    'last_fetched_at',
    'consecutive_failures',
    'retention_days',
)

LEGACY_ADD_COLUMNS = {
    'retention_days': sa.Column('retention_days', sa.Integer(), nullable=True),
    'consecutive_failures': sa.Column('consecutive_failures', sa.Integer(), nullable=True),
    'last_fetched_at': sa.Column('last_fetched_at', postgresql.TIMESTAMP(timezone=True), nullable=True),
    'last_error': sa.Column('last_error', sa.String(), nullable=True),
    'api_config': sa.Column('api_config', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    'refresh_interval': sa.Column('refresh_interval', sa.String(length=20), nullable=True),
}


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
    for name, column in ADD_COLUMNS.items():
        if name not in existing:
            op.add_column('data_sources', column)
    for name in DROP_COLUMNS:
        if name in existing:
            op.drop_column('data_sources', name)


def downgrade() -> None:
    existing = _existing_columns()
    if existing is None:
        return
    for name, column in LEGACY_ADD_COLUMNS.items():
        if name not in existing:
            op.add_column('data_sources', column)
    for name in ADD_COLUMNS:
        if name in existing:
            op.drop_column('data_sources', name)
