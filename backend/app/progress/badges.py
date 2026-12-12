"""Achievement criteria and rewards derived from durable account history."""

from dataclasses import dataclass
from datetime import datetime, timezone

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database.models import EarnedAchievement, QuestCompletionRecord, UserProgress
from app.progress.activity import completed_days, streak_milestones
from app.progress.service import QUEST_XP


@dataclass(frozen=True)
class Badge:
    id: str
    title: str
    description: str
    target: int
    cosmetic: str | None = None

    def with_progress(self, current: int) -> "Achievement":
        return Achievement(
            id=self.id,
            title=self.title,
            description=self.description,
            earned=current >= self.target,
            current=min(current, self.target),
            target=self.target,
            cosmetic=self.cosmetic,
        )


class Achievement(BaseModel):
    id: str
    title: str
    description: str
    earned: bool
    current: int
    target: int
    cosmetic: str | None


BADGES = (
    Badge("first-quest", "First Quest", "Complete your first quest.", 1),
    Badge("trailblazer", "Trailblazer", "Reach 250 total XP.", 250),
    Badge("questmaster", "Questmaster", "Complete 15 quests.", 15),
    Badge("campfire-keeper", "Campfire Keeper", "Complete quests on 3 consecutive UTC days.", 3, "pennant"),
    Badge("trails-end", "Trail’s End", "Complete your first questline.", 1, "frame"),
    Badge("hard-road", "Hard Road", "Complete 5 Hard quests.", 5, "trail-colors"),
    Badge("back-on-the-trail", "Back on the Trail", "Complete a quest after 7 full days away.", 1),
)


def achievements_for(db: Session, user_id: int) -> list[Achievement]:
    progress = db.get(UserProgress, user_id)
    xp = progress.total_xp if progress else 0
    completions = progress.completed_quests if progress else 0
    longest, returned = streak_milestones(completed_days(db, user_id, datetime.now(timezone.utc).date()))
    finished_line = db.get(EarnedAchievement, (user_id, "trails-end")) is not None
    # Hard quests uniquely award 50 XP, including completion snapshots from migration 0004.
    hard_count = db.scalar(select(func.count()).select_from(QuestCompletionRecord).where(
        QuestCompletionRecord.user_id == user_id,
        QuestCompletionRecord.xp == QUEST_XP["hard"],
    ))
    progress_by_id = {
        "first-quest": max(completions, int(xp > 0)),
        "trailblazer": xp,
        "questmaster": completions,
        "campfire-keeper": longest,
        "trails-end": int(finished_line),
        "hard-road": hard_count,
        "back-on-the-trail": int(returned),
    }
    return [badge.with_progress(progress_by_id[badge.id]) for badge in BADGES]
