"""Account preferences and server-side checks for cosmetic rewards."""

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict

from app.accounts.session import CurrentUser
from app.database.session import Database
from app.progress.badges import achievements_for

router = APIRouter(prefix="/preferences", tags=["Preferences"])


class Preferences(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    theme: Literal["classic", "golden-hour", "moonlit"]
    motion: Literal["system", "reduced"]
    cosmetic: Literal["none", "pennant", "frame", "trail-colors"]


@router.get("")
def view_preferences(user: CurrentUser) -> Preferences:
    return Preferences.model_validate(user)


@router.put("")
def save_preferences(body: Preferences, db: Database, user: CurrentUser) -> Preferences:
    if body.cosmetic != "none" and not any(
        badge.earned and badge.cosmetic == body.cosmetic for badge in achievements_for(db, user.id)
    ):
        raise HTTPException(403, "Earn the achievement before equipping this reward.")

    user.theme = body.theme
    user.motion = body.motion
    user.cosmetic = body.cosmetic
    db.commit()
    return body
