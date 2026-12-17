"""add shift of each signal in each period

Revision: 0003
Follows: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("signal_period", sa.Column("shift_index", sa.Double(), nullable=True))
    op.add_column("signal_period", sa.Column("shifted", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("signal_period", "shifted")
    op.drop_column("signal_period", "shift_index")
