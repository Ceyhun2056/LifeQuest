from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    StringConstraints,
    field_validator,
)
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.auth import Database, get_current_user
from app.models import Quest, QuestCompletionRecord, User, UserProgress
from app.monitoring import metrics
from app.progress import QUEST_XP, ProgressResponse, record_quest_completion

router = APIRouter(prefix="/quests", tags=["Quests"])

CurrentUser = Annotated[User, Depends(get_current_user)]
QuestId = Annotated[int, Path(gt=0, le=2_147_483_647)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Difficulty = Literal["easy", "medium", "hard"]


class QuestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    difficulty: Difficulty
    description: str | None = None
    due_at: AwareDatetime | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def reject_null_characters(cls, value: object) -> object:
        if isinstance(value, str) and "\x00" in value:
            raise ValueError("Text must not contain null characters.")
        return value


class QuestUpdate(QuestCreate):
    title: Title | None = None
    difficulty: Difficulty | None = None

    @field_validator("title", "difficulty")
    @classmethod
    def required_when_provided(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("This field cannot be null.")
        return value


class QuestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    difficulty: Difficulty
    description: str | None
    due_at: datetime | None
    questline_id: int | None
    position: int | None
    completed_at: datetime | None
    created_at: datetime

    @field_validator("due_at", "created_at", "completed_at")
    @classmethod
    def to_utc(cls, value: datetime | None) -> datetime | None:
        return value.astimezone(timezone.utc) if value is not None else None


class QuestCompletion(BaseModel):
    quest: QuestResponse
    progress: ProgressResponse


def get_owned_quest(db: Database, user: CurrentUser, quest_id: QuestId, *, lock: bool = False) -> Quest:
    query = select(Quest).where(Quest.id == quest_id, Quest.user_id == user.id)
    quest = db.scalar(query.with_for_update() if lock else query)
    if quest is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quest not found.")
    return quest


@router.post("", response_model=QuestResponse, status_code=status.HTTP_201_CREATED)
def create_quest(body: QuestCreate, db: Database, user: CurrentUser) -> QuestResponse:
    quest = Quest(user_id=user.id, **body.model_dump())
    db.add(quest)
    db.flush()
    response = QuestResponse.model_validate(quest)
    db.commit()
    return response


@router.get("", response_model=list[QuestResponse])
def list_quests(
    db: Database,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=2_147_483_647)] = 0,
) -> list[Quest]:
    query = select(Quest).where(Quest.user_id == user.id).order_by(Quest.id.desc())
    return list(db.scalars(query.offset(offset).limit(limit)))


@router.get("/{quest_id}", response_model=QuestResponse)
def view_quest(quest_id: QuestId, db: Database, user: CurrentUser) -> Quest:
    return get_owned_quest(db, user, quest_id)


@router.patch("/{quest_id}", response_model=QuestResponse)
def update_quest(quest_id: QuestId, body: QuestUpdate, db: Database, user: CurrentUser) -> QuestResponse:
    quest = get_owned_quest(db, user, quest_id, lock=True)
    for name, value in body.model_dump(exclude_unset=True).items():
        setattr(quest, name, value)
    response = QuestResponse.model_validate(quest)
    db.commit()
    return response


@router.post("/{quest_id}/complete")
def complete_quest(quest_id: QuestId, db: Database, user: CurrentUser) -> QuestCompletion:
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


@router.delete("/{quest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quest(quest_id: QuestId, db: Database, user: CurrentUser) -> Response:
    db.delete(get_owned_quest(db, user, quest_id, lock=True))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
