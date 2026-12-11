"""Store account avatars and snapshots of completed quests."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar", sa.String(20), nullable=False, server_default="trailkeeper"))
    op.create_table(
        "quest_completions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("xp", sa.Integer(), nullable=False),
    )
    op.create_index("ix_quest_completions_user_date", "quest_completions", ["user_id", "completed_at"])
    op.execute("""
        INSERT INTO quest_completions (user_id, title, completed_at, xp)
        SELECT user_id, title, completed_at,
               CASE difficulty WHEN 'easy' THEN 10 WHEN 'medium' THEN 25 ELSE 50 END
        FROM quests WHERE completed_at IS NOT NULL ORDER BY completed_at, id
    """)


def downgrade() -> None:
    op.drop_table("quest_completions")
    op.drop_column("users", "avatar")
