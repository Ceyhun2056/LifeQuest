from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.session import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    theme: Mapped[str] = mapped_column(String(20), server_default="classic")
    motion: Mapped[str] = mapped_column(String(10), server_default="system")
    cosmetic: Mapped[str] = mapped_column(String(20), server_default="none")
    avatar: Mapped[str] = mapped_column(String(20), server_default="trailkeeper")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Questline(Base):
    __tablename__ = "questlines"
    __table_args__ = (UniqueConstraint("id", "user_id", name="uq_questlines_id_user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    goal: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Quest(Base):
    __tablename__ = "quests"
    __table_args__ = (
        ForeignKeyConstraint(
            ["questline_id", "user_id"],
            ["questlines.id", "questlines.user_id"],
            name="fk_quests_owned_questline",
        ),
        CheckConstraint("difficulty IN ('easy', 'medium', 'hard')", name="ck_quests_difficulty"),
        CheckConstraint("position > 0", name="ck_quests_positive_position"),
        CheckConstraint(
            "(questline_id IS NULL AND position IS NULL) OR "
            "(questline_id IS NOT NULL AND position IS NOT NULL)",
            name="ck_quests_questline_position",
        ),
        UniqueConstraint("questline_id", "position", name="uq_quests_questline_position"),
        CheckConstraint(
            "repeat IS NULL OR (repeat IN ('daily', 'weekly') AND due_at IS NOT NULL AND questline_id IS NULL)",
            name="ck_quests_repeat",
        ),
        CheckConstraint("NOT milestone OR questline_id IS NOT NULL", name="ck_quests_milestone"),
        Index("ix_quests_user_id_due_at", "user_id", "due_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    questline_id: Mapped[int | None]
    position: Mapped[int | None]
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    repeat: Mapped[str | None] = mapped_column(String(6))
    milestone: Mapped[bool] = mapped_column(server_default=false())
    difficulty: Mapped[str] = mapped_column(String(6))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class QuestCompletionRecord(Base):
    __tablename__ = "quest_completions"
    __table_args__ = (Index("ix_quest_completions_user_date", "user_id", "completed_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(200))
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    xp: Mapped[int]
    questline_id: Mapped[int | None]
    finished_questline: Mapped[bool] = mapped_column(server_default=false())


class EarnedAchievement(Base):
    __tablename__ = "earned_achievements"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    achievement_id: Mapped[str] = mapped_column(String(30), primary_key=True)


class UserProgress(Base):
    __tablename__ = "user_progress"
    __table_args__ = (
        CheckConstraint("total_xp >= 0", name="ck_user_progress_nonnegative_xp"),
        CheckConstraint("level >= 1", name="ck_user_progress_positive_level"),
        CheckConstraint("completed_quests >= 0", name="ck_user_progress_nonnegative_completed_quests"),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    total_xp: Mapped[int] = mapped_column(server_default="0")
    level: Mapped[int] = mapped_column(server_default="1")
    completed_quests: Mapped[int] = mapped_column(server_default="0")


class AccountSession(Base):
    __tablename__ = "account_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
