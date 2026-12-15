"""Owner-scoped quest loading and atomic completion."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database.models import Quest, QuestCompletionRecord, User, UserProgress
from app.monitoring.metrics import metrics
from app.progress.badges import achievements_for
from app.progress.service import ProgressResponse, award_completion_xp, lock_progress
from app.questlines.finishing import record_questline_finish
from app.quests.recurrence import schedule_next_occurrence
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
        leveled_up = False
        xp_awarded = 0
        unlocked_achievements = []
        next_quest = None
        if quest.completed_at is None:
            # Serialize by account so simultaneous completions cannot announce the same badge.
            progress = lock_progress(db, user.id)
            earned_before = {badge.id for badge in achievements_for(db, user.id) if badge.earned}
            previous_level = ProgressResponse.from_progress(progress).level
            quest.completed_at = datetime.now(timezone.utc)
            xp_awarded = award_completion_xp(progress, quest.difficulty)
            leveled_up = progress.level > previous_level
            finished_questline = record_questline_finish(db, quest)
            next_quest = schedule_next_occurrence(db, quest, quest.completed_at)
            db.add(QuestCompletionRecord(
                user_id=user.id,
                title=quest.title,
                completed_at=quest.completed_at,
                xp=xp_awarded,
                questline_id=quest.questline_id,
                finished_questline=finished_questline,
            ))
            db.flush()
            unlocked_achievements = [
                badge for badge in achievements_for(db, user.id) if badge.earned and badge.id not in earned_before
            ]
        else:
            progress = db.get(UserProgress, user.id)

        response = QuestCompletion(
            quest=QuestResponse.model_validate(quest),
            progress=ProgressResponse.from_progress(progress),
            xp_awarded=xp_awarded,
            unlocked_achievements=unlocked_achievements,
            leveled_up=leveled_up,
            next_quest=QuestResponse.model_validate(next_quest) if next_quest is not None else None,
        )
        db.commit()
    except SQLAlchemyError:
        metrics.record_completion_failure()
        db.rollback()
        raise HTTPException(500, "Quest completion could not be saved.") from None
    return response
