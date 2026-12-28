"""Add schools and hospitals used by the risk score.

Revision ID: 0009_sensitive_sites
Revises: 0008_optional_interval
"""

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geometry

revision = "0009_sensitive_sites"
down_revision = "0008_optional_interval"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sensitive_sites",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("geom", Geometry("POINT", srid=4326, spatial_index=False), nullable=False),
        sa.Column("ward", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("type IN ('SCHOOL', 'HOSPITAL')", name="ck_sensitive_sites_type"),
    )
    # Radius searches cast to geography for metres, so index the same expression.
    op.execute(
        "CREATE INDEX idx_sensitive_sites_geog ON sensitive_sites USING GIST (geography(geom))"
    )


def downgrade() -> None:
    op.drop_table("sensitive_sites")
