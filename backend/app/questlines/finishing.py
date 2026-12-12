"""Save evidence of finishing a questline at the time its final step is completed."""

from sqlalchemy import exists, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.database.models import EarnedAchievement, Quest


def record_questline_finish(db: Session, quest: Quest) -> bool:
    if quest.questline_id is None:
        return False

    # Completion already holds the account's progress lock. Concurrent completions
    # therefore check for unfinished steps after the preceding completion commits.
    unfinished = db.scalar(select(exists().where(
        Quest.user_id == quest.user_id,
        Quest.questline_id == quest.questline_id,
        Quest.id != quest.id,
        Quest.completed_at.is_(None),
    )))
    if unfinished:
        return False

    db.execute(insert(EarnedAchievement).values(
        user_id=quest.user_id, achievement_id="trails-end",
    ).on_conflict_do_nothing())
    return True
