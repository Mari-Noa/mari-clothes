"""theme photo mode

Revision ID: a4d2c9e1b7f3
Revises: 768f8d0938a5
Create Date: 2026-12-20 20:15:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a4d2c9e1b7f3"
down_revision: str | Sequence[str] | None = "768f8d0938a5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("photo_mode", sa.String(length=10), server_default="banner", nullable=False)
        )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("photo_mode")
