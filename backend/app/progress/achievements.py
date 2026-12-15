from fastapi import APIRouter

from app.accounts.session import CurrentUser
from app.database.session import Database
from app.progress.badges import Achievement, achievements_for

router = APIRouter(prefix="/achievements", tags=["Achievements"])


@router.get("")
def list_achievements(db: Database, user: CurrentUser) -> list[Achievement]:
    return achievements_for(db, user.id)
