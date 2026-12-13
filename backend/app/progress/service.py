"""XP thresholds and transaction-scoped progress updates."""

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.database.models import UserProgress

QUEST_XP = {"easy": 10, "medium": 25, "hard": 50}


def level_for_xp(total_xp: int) -> int:
    if total_xp < 300:
        return 1 + total_xp // 100
    return 4 + (total_xp - 300) // 150


class ProgressResponse(BaseModel):
    total_xp: int
    level: int
    next_level_xp: int

    @classmethod
    def from_progress(cls, progress: UserProgress | None) -> "ProgressResponse":
        total_xp = progress.total_xp if progress else 0
        level = level_for_xp(total_xp)
        next_level_xp = level * 100 if level < 4 else 300 + (level - 3) * 150
        return cls(total_xp=total_xp, level=level, next_level_xp=next_level_xp)


def lock_progress(db: Session, user_id: int) -> UserProgress:
    # Accounts created before progress was initialized can still earn XP.
    db.execute(insert(UserProgress).values(user_id=user_id).on_conflict_do_nothing())
    statement = select(UserProgress).where(UserProgress.user_id == user_id).with_for_update()
    return db.scalars(statement).one()


def award_completion_xp(progress: UserProgress, difficulty: str) -> int:
    awarded_xp = QUEST_XP[difficulty]
    progress.total_xp += awarded_xp
    progress.completed_quests += 1
    progress.level = level_for_xp(progress.total_xp)
    return awarded_xp
