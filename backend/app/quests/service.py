"""Owner-scoped quest loading and atomic completion."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database.models import Quest, QuestCompletionRecord, User, UserProgress
from app.monitoring.metrics import metrics
from app.progress.service import QUEST_XP, ProgressResponse, record_quest_completion
from app.quests.schemas import QuestCompletion, QuestResponse


def get_owned_quest(db: Session, user: User, quest_id: int, *, lock: bool = False) -> Quest:
    query = select(Quest).where(Quest.id == quest_id, Quest.user_id == user.id)
    quest = db.scalar(query.with_for_update() if lock else query)
    if quest is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quest not found.")
    return quest


def complete_owned_quest(quest_id: int, db: Session, user: User) -> QuestCompletion:
    # Hold the row lock until XP, the quest and its journal record commit together.
    try:
        quest = get_owned_quest(db, user, quest_id, lock=True)
        if quest.completed_at is None:
            quest.completed_at = datetime.now(timezone.utc)
            progress = record_quest_completion(db, user.id, quest.difficulty)
            db.add(QuestCompletionRecord(
                user_id=user.id,
                title=quest.title,
                completed_at=quest.completed_at,
                xp=QUEST_XP[quest.difficulty],
            ))
        else:
            progress = db.get(UserProgress, user.id)

        response = QuestCompletion(
            quest=QuestResponse.model_validate(quest),
            progress=ProgressResponse.from_progress(progress),
        )
        db.commit()
    except SQLAlchemyError:
        metrics.record_completion_failure()
        db.rollback()
        raise HTTPException(500, "Quest completion could not be saved.") from None
    return response
