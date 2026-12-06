from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth import Database, get_current_user
from app.models import User, UserProgress

router = APIRouter(prefix="/achievements", tags=["Achievements"])


class Achievement(BaseModel):
    id: str
    title: str
    description: str
    earned: bool


@router.get("")
def list_achievements(db: Database, user: Annotated[User, Depends(get_current_user)]) -> list[Achievement]:
    progress = db.get(UserProgress, user.id)
    total_xp = progress.total_xp if progress else 0
    completed_quests = progress.completed_quests if progress else 0

    return [
        Achievement(
            id="first-quest",
            title="First Quest",
            description="Complete your first quest.",
            # Accounts can have earned XP from quests deleted before the count was introduced.
            earned=completed_quests >= 1 or total_xp > 0,
        ),
        Achievement(
            id="trailblazer",
            title="Trailblazer",
            description="Reach 250 total XP.",
            earned=total_xp >= 250,
        ),
        Achievement(
            id="questmaster",
            title="Questmaster",
            description="Complete 15 quests.",
            earned=completed_quests >= 15,
        ),
    ]
