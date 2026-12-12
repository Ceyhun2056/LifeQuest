"""Upcoming deadlines and recent quest activity for the weekly planner."""

from datetime import datetime, time, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from app.accounts.session import CurrentUser
from app.database.models import Quest, QuestCompletionRecord
from app.database.session import Database
from app.quests.schemas import QuestResponse

router = APIRouter(prefix="/planner", tags=["Planner"])


class WeeklyRecap(BaseModel):
    quests_completed: int
    xp_earned: int
    questlines_advanced: int
    questlines_finished: int


class WeeklyPlan(BaseModel):
    time_zone: str
    quests: list[QuestResponse]
    recap: WeeklyRecap


def weekly_recap(db: Session, user_id: int, start: datetime, end: datetime) -> WeeklyRecap:
    history = QuestCompletionRecord
    finished_questlines = func.count(distinct(history.questline_id)).filter(history.finished_questline)
    quests, xp, advanced, finished = db.execute(
        select(
            func.count(history.id),
            func.coalesce(func.sum(history.xp), 0),
            func.count(distinct(history.questline_id)),
            finished_questlines,
        ).where(history.user_id == user_id, history.completed_at >= start, history.completed_at < end)
    ).one()
    return WeeklyRecap(quests_completed=quests, xp_earned=xp, questlines_advanced=advanced,
                       questlines_finished=finished)


@router.get("")
def view_week(
    db: Database, user: CurrentUser,
    time_zone: Annotated[str, Query(min_length=1, max_length=64)] = "UTC",
) -> WeeklyPlan:
    try:
        zone = ZoneInfo(time_zone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(422, "Use a valid IANA time zone.") from None

    # Use local midnight boundaries so a daylight-saving transition doesn't shift a day.
    today = datetime.now(zone).date()
    start = datetime.combine(today, time.min, zone)
    end = datetime.combine(today + timedelta(days=7), time.min, zone)
    due_quests = select(Quest).where(
        Quest.user_id == user.id, Quest.completed_at.is_(None), Quest.due_at >= start, Quest.due_at < end,
    ).order_by(Quest.due_at, Quest.id)
    return WeeklyPlan(
        time_zone=time_zone,
        quests=[QuestResponse.model_validate(quest) for quest in db.scalars(due_quests)],
        recap=weekly_recap(db, user.id, start - timedelta(days=6), start + timedelta(days=1)),
    )
