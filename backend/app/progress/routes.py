from fastapi import APIRouter

from app.accounts.session import CurrentUser
from app.database.models import UserProgress
from app.database.session import Database
from app.progress.service import ProgressResponse

router = APIRouter(prefix="/progress", tags=["Progress"])


@router.get("")
def view_progress(db: Database, user: CurrentUser) -> ProgressResponse:
    return ProgressResponse.from_progress(db.get(UserProgress, user.id))
