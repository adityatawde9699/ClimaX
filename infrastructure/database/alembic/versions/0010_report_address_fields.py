"""Record how citizens describe a report's place and strength, and name stations.

Revision ID: 0010_report_address
Revises: 0009_sensitive_sites
"""

import sqlalchemy as sa
from alembic import op

revision = "0010_report_address"
down_revision = "0009_sensitive_sites"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("citizen_reports", sa.Column("pincode", sa.String(6), nullable=True))
    op.add_column("citizen_reports", sa.Column("emission_level", sa.String(20), nullable=True))
    op.add_column("citizen_reports", sa.Column("location_precision", sa.String(20), nullable=True))
    op.add_column("citizen_reports", sa.Column("matched_place", sa.String(500), nullable=True))
    op.add_column("sensors", sa.Column("location_name", sa.String(200), nullable=True))


def downgrade() -> None:
    op.drop_column("sensors", "location_name")
    for column in ("matched_place", "location_precision", "emission_level", "pincode"):
        op.drop_column("citizen_reports", column)
