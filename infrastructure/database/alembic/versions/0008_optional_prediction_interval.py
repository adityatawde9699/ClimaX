"""Allow predictions whose provider publishes no confidence interval.

Revision ID: 0008_optional_interval
Revises: 0007_google_identity
"""

import sqlalchemy as sa
from alembic import op

revision = "0008_optional_interval"
down_revision = "0007_google_identity"
branch_labels = None
depends_on = None

COLUMNS = ("confidence_interval_low", "confidence_interval_high")


def upgrade() -> None:
    for column in COLUMNS:
        op.alter_column("predictions", column, existing_type=sa.Float(), nullable=True)


def downgrade() -> None:
    # Forecasts are regenerated on request. Drop the ones the old schema cannot hold
    # rather than inventing an interval for them.
    op.execute(
        "DELETE FROM predictions WHERE confidence_interval_low IS NULL "
        "OR confidence_interval_high IS NULL"
    )
    for column in COLUMNS:
        op.alter_column("predictions", column, existing_type=sa.Float(), nullable=False)
