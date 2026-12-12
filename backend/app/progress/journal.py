from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.accounts.session import CurrentUser
from app.database.session import Database
from app.database.models import QuestCompletionRecord, UserProgress

from app.progress.activity import completed_days, current_streak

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
    day_totals = completed_days(db, user.id, today)

    week_dates = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    history = select(QuestCompletionRecord).where(QuestCompletionRecord.user_id == user.id)
    if before is not None:
        history = history.where(QuestCompletionRecord.id < before)
    records = db.scalars(history.order_by(QuestCompletionRecord.id.desc()).limit(21)).all()
    progress = db.get(UserProgress, user.id)
    return JournalResponse(
        completed_count=progress.completed_quests if progress else 0,
        current_streak=current_streak(day_totals, today),
        week=[JournalDay(date=day, xp=day_totals.get(day, 0)) for day in week_dates],
        entries=[JournalEntry.model_validate(record) for record in records[:20]],
        has_more=len(records) > 20,
    )
