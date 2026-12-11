"""update datasource model

Revision ID: b841a7677b29
Revises:
Create Date: 2026-11-20 17:37:58.493831

Made idempotent: some deployments have tables created via
create_all (from a later model) but an empty alembic_version, so
`alembic upgrade head` replays this migration against a table that
already has the columns and used to fail with DuplicateColumnError.
Add/drop now only apply when the column state actually requires it;
a missing table is skipped (create_all will build it from the
current model on app startup).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'b841a7677b29'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ADD_COLUMNS = {
    'mongo_uri_encrypted': sa.Column('mongo_uri_encrypted', sa.String(), nullable=True),
    'mongo_database': sa.Column('mongo_database', sa.String(length=100), nullable=True),
    'mongo_collection': sa.Column('mongo_collection', sa.String(length=100), nullable=True),
    'csv_config': sa.Column('csv_config', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    # server_default so adding this NOT NULL column to a populated
    # table (rows created before the column existed) succeeds.
    'is_active': sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
    'row_count': sa.Column('row_count', sa.Integer(), nullable=True),
    'updated_at': sa.Column(
        'updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False
    ),
}

DROP_COLUMNS = ('status', 'config')

LEGACY_ADD_COLUMNS = {
    'config': sa.Column('config', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    'status': sa.Column('status', sa.String(length=20), nullable=False),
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
