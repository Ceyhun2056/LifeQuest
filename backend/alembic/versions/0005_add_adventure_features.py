"""Add account preferences, recurring quests, and richer completion history."""

from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("theme", sa.String(20), nullable=False, server_default="classic"))
    op.add_column("users", sa.Column("motion", sa.String(10), nullable=False, server_default="system"))
    op.add_column("users", sa.Column("cosmetic", sa.String(20), nullable=False, server_default="none"))
    op.add_column("quests", sa.Column("repeat", sa.String(6), nullable=True))
    op.add_column("quests", sa.Column("milestone", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_check_constraint(
        "ck_quests_repeat", "quests",
        "repeat IS NULL OR (repeat IN ('daily', 'weekly') AND due_at IS NOT NULL AND questline_id IS NULL)",
    )
    op.create_check_constraint("ck_quests_milestone", "quests", "NOT milestone OR questline_id IS NOT NULL")
    # Keep these snapshots independent of questline deletion or membership edits.
    op.add_column("quest_completions", sa.Column("questline_id", sa.Integer(), nullable=True))
    op.add_column(
        "quest_completions",
        sa.Column("finished_questline", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table(
        "earned_achievements",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("achievement_id", sa.String(30), primary_key=True),
    )
    op.execute("""
        INSERT INTO earned_achievements (user_id, achievement_id)
        SELECT DISTINCT user_id, 'trails-end'
        FROM (
            SELECT user_id, questline_id FROM quests
            WHERE questline_id IS NOT NULL GROUP BY user_id, questline_id
            HAVING count(*) = count(completed_at)
        ) AS completed_lines
    """)


def downgrade() -> None:
    op.drop_table("earned_achievements")
    op.drop_column("quest_completions", "finished_questline")
    op.drop_column("quest_completions", "questline_id")
    op.drop_constraint("ck_quests_milestone", "quests", type_="check")
    op.drop_constraint("ck_quests_repeat", "quests", type_="check")
    op.drop_column("quests", "milestone")
    op.drop_column("quests", "repeat")
    for column in ("cosmetic", "motion", "theme"):
        op.drop_column("users", column)
