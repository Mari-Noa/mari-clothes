"""soft themes

Revision ID: 25d2f3eaa1e6
Revises: 60e8eb026bd2
Create Date: 2026-12-19 17:00:04.133387

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "25d2f3eaa1e6"
down_revision: str | Sequence[str] | None = "60e8eb026bd2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    # The old themes (normal, cyber, girly) are gone: move everyone to the new default.
    op.execute("UPDATE users SET theme = 'blush' WHERE theme NOT IN ('blush', 'sage', 'lavender', 'latte')")


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("UPDATE users SET theme = 'normal'")
