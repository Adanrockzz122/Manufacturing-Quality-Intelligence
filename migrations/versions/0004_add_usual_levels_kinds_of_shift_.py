"""add usual levels, kinds of shift, documents and capacity

Revision: 0004
Follows: 0003
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "analysis",
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("content", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.PrimaryKeyConstraint("name", name=op.f("pk_analysis")),
    )
    op.create_table(
        "capacity",
        sa.Column("scored_by", sa.String(), nullable=False),
        sa.Column("inspected", sa.Integer(), nullable=False),
        sa.Column("expected_found", sa.Double(), nullable=False),
        sa.Column("found_at_random", sa.Double(), nullable=False),
        sa.Column("actually_found", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["scored_by"], ["model_health.scored_by"], name=op.f("fk_capacity_scored_by")
        ),
        sa.PrimaryKeyConstraint("scored_by", "inspected", name=op.f("pk_capacity")),
    )
    # An existing installation holds parts already. The next load replaces them.
    op.add_column("part", sa.Column("measured", sa.Integer(), nullable=False, server_default="0"))
    op.alter_column("part", "measured", server_default=None)
    op.add_column("part", sa.Column("far_signals", sa.Integer(), nullable=True))
    op.add_column("signal_period", sa.Column("readings_index", sa.Double(), nullable=True))
    op.add_column("signal_period", sa.Column("readings_shifted", sa.Boolean(), nullable=True))
    op.add_column("signal_period", sa.Column("measuring_changed", sa.Boolean(), nullable=True))
    op.add_column("signal_period", sa.Column("usual_level", sa.Double(), nullable=True))
    op.add_column("signal_period", sa.Column("usual_spread", sa.Double(), nullable=True))


def downgrade() -> None:
    op.drop_column("signal_period", "usual_spread")
    op.drop_column("signal_period", "usual_level")
    op.drop_column("signal_period", "measuring_changed")
    op.drop_column("signal_period", "readings_shifted")
    op.drop_column("signal_period", "readings_index")
    op.drop_column("part", "far_signals")
    op.drop_column("part", "measured")
    op.drop_table("capacity")
    op.drop_table("analysis")
