"""Validation and scheduling for standalone recurring quests."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.database.models import Quest

REPEAT_INTERVALS = {"daily": timedelta(days=1), "weekly": timedelta(days=7)}


def validate_schedule(quest: Quest) -> None:
    if quest.repeat and (quest.due_at is None or quest.questline_id is not None):
        raise HTTPException(422, "Recurring quests need a deadline and must be standalone.")
    if quest.milestone and quest.questline_id is None:
        raise HTTPException(422, "Only questline steps can be milestones.")


def schedule_next_occurrence(db: Session, quest: Quest, completed_at: datetime) -> Quest | None:
    if quest.repeat is None or quest.due_at is None:
        return None

    interval = REPEAT_INTERVALS[quest.repeat]
    due_at = quest.due_at.astimezone(timezone.utc)
    intervals_elapsed = max(1, (completed_at - due_at) // interval + 1)
    # Keep the cadence and skip missed deadlines. Each new occurrence starts with zero XP.
    next_quest = Quest(
        user_id=quest.user_id,
        title=quest.title,
        description=quest.description,
        difficulty=quest.difficulty,
        due_at=due_at + interval * intervals_elapsed,
        repeat=quest.repeat,
    )
    db.add(next_quest)
    return next_quest
