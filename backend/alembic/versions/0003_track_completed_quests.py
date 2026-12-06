"""Track lifetime quest completions for achievements."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "user_progress",
        sa.Column("completed_quests", sa.Integer(), server_default="0", nullable=False),
    )
    op.create_check_constraint(
        "ck_user_progress_nonnegative_completed_quests",
        "user_progress",
        "completed_quests >= 0",
    )
    op.execute("""
        INSERT INTO user_progress (user_id, completed_quests)
        SELECT user_id, count(*)
        FROM quests
        WHERE completed_at IS NOT NULL
        GROUP BY user_id
        ON CONFLICT (user_id)
        DO UPDATE SET completed_quests = EXCLUDED.completed_quests
    """)


def downgrade() -> None:
    op.drop_constraint(
        "ck_user_progress_nonnegative_completed_quests", "user_progress", type_="check",
    )
    op.drop_column("user_progress", "completed_quests")
