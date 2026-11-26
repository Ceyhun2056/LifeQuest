"""Create core tables"""

import sqlalchemy as sa
from alembic import op


revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('email', sa.String(length=320), nullable=False),
        sa.Column('password_hash', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email'),
    )
    op.create_table(
        'questlines',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('goal', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('id', 'user_id', name='uq_questlines_id_user_id'),
    )
    op.create_index(op.f('ix_questlines_user_id'), 'questlines', ['user_id'], unique=False)
    op.create_table(
        'user_progress',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('total_xp', sa.Integer(), server_default='0', nullable=False),
        sa.Column('level', sa.Integer(), server_default='1', nullable=False),
        sa.CheckConstraint('level >= 1', name='ck_user_progress_positive_level'),
        sa.CheckConstraint('total_xp >= 0', name='ck_user_progress_nonnegative_xp'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id'),
    )
    op.create_table(
        'quests',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('questline_id', sa.Integer(), nullable=True),
        sa.Column('position', sa.Integer(), nullable=True),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('difficulty', sa.String(length=6), nullable=False),
        sa.Column('due_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("difficulty IN ('easy', 'medium', 'hard')", name='ck_quests_difficulty'),
        sa.CheckConstraint('(questline_id IS NULL AND position IS NULL) OR (questline_id IS NOT NULL AND position IS NOT NULL)', name='ck_quests_questline_position'),
        sa.CheckConstraint('position > 0', name='ck_quests_positive_position'),
        sa.ForeignKeyConstraint(['questline_id', 'user_id'], ['questlines.id', 'questlines.user_id'], name='fk_quests_owned_questline'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('questline_id', 'position', name='uq_quests_questline_position'),
    )
    op.create_index('ix_quests_user_id_due_at', 'quests', ['user_id', 'due_at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_quests_user_id_due_at', table_name='quests')
    op.drop_table('quests')
    op.drop_table('user_progress')
    op.drop_index(op.f('ix_questlines_user_id'), table_name='questlines')
    op.drop_table('questlines')
    op.drop_table('users')
