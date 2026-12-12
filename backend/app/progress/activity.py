"""Calendar-day queries shared by the Journal, achievements, and weekly views."""

from datetime import date, timedelta

from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from app.database.models import QuestCompletionRecord


def completed_days(db: Session, user_id: int, through: date) -> dict[date, int]:
    completion_day = cast(func.timezone("UTC", QuestCompletionRecord.completed_at), Date)
    totals = db.execute(
        select(completion_day, func.sum(QuestCompletionRecord.xp))
        .where(QuestCompletionRecord.user_id == user_id, completion_day <= through)
        .group_by(completion_day)
        .order_by(completion_day)
    )
    return {day: xp for day, xp in totals}


def current_streak(days: dict[date, int], today: date) -> int:
    day = today if today in days else today - timedelta(days=1)
    streak = 0
    while day in days:
        streak += 1
        day -= timedelta(days=1)
    return streak


def streak_milestones(days: dict[date, int]) -> tuple[int, bool]:
    longest = run = 0
    returned_after_break = False
    previous = None
    for day in days:
        distance = (day - previous).days if previous is not None else 0
        run = run + 1 if distance == 1 else 1
        longest = max(longest, run)
        returned_after_break |= distance >= 8
        previous = day
    return longest, returned_after_break
