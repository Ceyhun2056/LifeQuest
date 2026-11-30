from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, or_, select, update

from app.auth import Database
from app.models import Quest, Questline
from app.quests import CurrentUser, QuestCreate, QuestId, QuestResponse, Title

router = APIRouter(prefix="/questlines", tags=["Questlines"])
PositiveId = Annotated[int, Field(gt=0, le=2_147_483_647)]


class QuestMembership(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quest_ids: list[PositiveId]

    @field_validator("quest_ids")
    @classmethod
    def unique_quests(cls, ids: list[int]) -> list[int]:
        if len(ids) != len(set(ids)):
            raise ValueError("Each quest can appear only once.")
        return ids


class QuestlineFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    goal: str | None = None

    @field_validator("title", "goal", mode="before")
    @classmethod
    def reject_null_characters(cls, value: object) -> object:
        return QuestCreate.reject_null_characters(value)


class QuestlineCreate(QuestlineFields, QuestMembership):
    quest_ids: list[PositiveId] = Field(default_factory=list)
    quests: list[QuestCreate] = Field(default_factory=list)


class QuestlineUpdate(QuestlineFields):
    title: Title | None = None

    @field_validator("title")
    @classmethod
    def required_when_provided(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("Title cannot be null.")
        return value


class QuestlineSummary(BaseModel):
    id: int
    title: str
    goal: str | None
    created_at: datetime
    total_quests: int
    completed_quests: int


class QuestlineResponse(QuestlineSummary):
    quests: list[QuestResponse]


def summary(questline: Questline, total: int, completed: int) -> QuestlineSummary:
    return QuestlineSummary(
        id=questline.id,
        title=questline.title,
        goal=questline.goal,
        created_at=questline.created_at,
        total_quests=total,
        completed_quests=completed,
    )


def details(db: Database, questline: Questline) -> QuestlineResponse:
    query = select(Quest).where(
        Quest.questline_id == questline.id, Quest.user_id == questline.user_id
    ).order_by(Quest.position)
    quests = [QuestResponse.model_validate(quest) for quest in db.scalars(query)]
    counts = summary(questline, len(quests), sum(quest.completed_at is not None for quest in quests))
    return QuestlineResponse(**counts.model_dump(), quests=quests)


def get_owned_questline(
    db: Database, user: CurrentUser, questline_id: QuestId, *, lock: bool = False
) -> Questline:
    query = select(Questline).where(Questline.id == questline_id, Questline.user_id == user.id)
    questline = db.scalar(query.with_for_update() if lock else query)
    if questline is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Questline not found.")
    return questline


def set_membership(db: Database, questline: Questline, quest_ids: list[int]) -> None:
    # Lock affected quests in ID order so simultaneous membership changes serialize.
    query = select(Quest).where(
        Quest.user_id == questline.user_id,
        or_(Quest.questline_id == questline.id, Quest.id.in_(quest_ids)),
    ).order_by(Quest.id).with_for_update()
    by_id = {quest.id: quest for quest in db.scalars(query)}
    if any(quest_id not in by_id for quest_id in quest_ids):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quest not found.")

    selected = [by_id[quest_id] for quest_id in quest_ids]
    if any(quest.questline_id not in (None, questline.id) for quest in selected):
        raise HTTPException(status.HTTP_409_CONFLICT, "A quest already belongs to another questline.")

    # Clear old positions before assigning new ones to allow swaps under the unique constraint.
    for quest in by_id.values():
        if quest.questline_id == questline.id:
            quest.questline_id = None
            quest.position = None
    db.flush()

    for position, quest in enumerate(selected, 1):
        quest.questline_id = questline.id
        quest.position = position


@router.post("", status_code=status.HTTP_201_CREATED)
def create_questline(body: QuestlineCreate, db: Database, user: CurrentUser) -> QuestlineResponse:
    questline = Questline(user_id=user.id, title=body.title, goal=body.goal)
    db.add(questline)
    db.flush()
    if body.quest_ids:
        set_membership(db, questline, body.quest_ids)
    for position, quest in enumerate(body.quests, len(body.quest_ids) + 1):
        db.add(Quest(user_id=user.id, questline_id=questline.id, position=position, **quest.model_dump()))
    db.flush()
    response = details(db, questline)
    db.commit()
    return response


@router.get("")
def list_questlines(
    db: Database,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=2_147_483_647)] = 0,
) -> list[QuestlineSummary]:
    query = (
        select(Questline, func.count(Quest.id), func.count(Quest.completed_at))
        .outerjoin(Quest, (Quest.questline_id == Questline.id) & (Quest.user_id == Questline.user_id))
        .where(Questline.user_id == user.id)
        .group_by(Questline.id)
        .order_by(Questline.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return [summary(questline, total, completed) for questline, total, completed in db.execute(query)]


@router.get("/{questline_id}")
def view_questline(questline_id: QuestId, db: Database, user: CurrentUser) -> QuestlineResponse:
    return details(db, get_owned_questline(db, user, questline_id))


@router.patch("/{questline_id}")
def update_questline(
    questline_id: QuestId, body: QuestlineUpdate, db: Database, user: CurrentUser
) -> QuestlineResponse:
    questline = get_owned_questline(db, user, questline_id, lock=True)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(questline, field, value)
    response = details(db, questline)
    db.commit()
    return response


@router.put("/{questline_id}/quests")
def replace_quests(
    questline_id: QuestId, body: QuestMembership, db: Database, user: CurrentUser
) -> QuestlineResponse:
    questline = get_owned_questline(db, user, questline_id, lock=True)
    set_membership(db, questline, body.quest_ids)
    db.flush()
    response = details(db, questline)
    db.commit()
    return response


@router.delete("/{questline_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_questline(questline_id: QuestId, db: Database, user: CurrentUser) -> Response:
    questline = get_owned_questline(db, user, questline_id, lock=True)
    db.execute(
        update(Quest).where(Quest.questline_id == questline.id, Quest.user_id == user.id)
        .values(questline_id=None, position=None)
    )
    db.delete(questline)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
