"""smarter outfits: rain-safe items, weekday style

Revision ID: c3d9e7f2a1b5
Revises: b7e3f1a9c2d4
Create Date: 2026-12-22 19:30:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c3d9e7f2a1b5"
down_revision: str | Sequence[str] | None = "b7e3f1a9c2d4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("items") as batch_op:
        batch_op.add_column(sa.Column("rain_ok", sa.Boolean(), server_default=sa.true(), nullable=False))
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("weekday_style", sa.Boolean(), server_default=sa.true(), nullable=False)
        )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("weekday_style")
    with op.batch_alter_table("items") as batch_op:
        batch_op.drop_column("rain_ok")
