from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import Date, cast, func, select

from app.accounts.session import CurrentUser
from app.database.session import Database
from app.database.models import QuestCompletionRecord, UserProgress

router = APIRouter(prefix="/journal", tags=["Journal"])


class JournalEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    completed_at: datetime
    xp: int


class JournalDay(BaseModel):
    date: date
    xp: int


class JournalResponse(BaseModel):
    completed_count: int
    current_streak: int
    week: list[JournalDay]
    entries: list[JournalEntry]
    has_more: bool


@router.get("")
def view_journal(
    db: Database,
    user: CurrentUser,
    before: Annotated[int | None, Query(ge=1)] = None,
) -> JournalResponse:
    today = datetime.now(timezone.utc).date()
    completion_day = cast(func.timezone("UTC", QuestCompletionRecord.completed_at), Date)
    day_totals = dict(db.execute(
        select(completion_day, func.sum(QuestCompletionRecord.xp))
        .where(QuestCompletionRecord.user_id == user.id, completion_day <= today)
        .group_by(completion_day)
    ).tuples().all())

    day = today if today in day_totals else today - timedelta(days=1)
    streak = 0
    while day in day_totals:
        streak += 1
        day -= timedelta(days=1)

    week_dates = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    history = select(QuestCompletionRecord).where(QuestCompletionRecord.user_id == user.id)
    if before is not None:
        history = history.where(QuestCompletionRecord.id < before)
    records = db.scalars(history.order_by(QuestCompletionRecord.id.desc()).limit(21)).all()
    progress = db.get(UserProgress, user.id)
    return JournalResponse(
        completed_count=progress.completed_quests if progress else 0,
        current_streak=streak,
        week=[JournalDay(date=day, xp=day_totals.get(day, 0)) for day in week_dates],
        entries=[JournalEntry.model_validate(record) for record in records[:20]],
        has_more=len(records) > 20,
    )
