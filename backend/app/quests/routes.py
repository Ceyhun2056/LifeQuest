from typing import Annotated

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import select

from app.accounts.session import CurrentUser
from app.database.models import Quest
from app.database.session import Database
from app.quests.schemas import QuestCompletion, QuestId, QuestResponse, QuestUpdate, StandaloneQuestCreate
from app.quests.recurrence import validate_schedule
from app.quests.service import complete_owned_quest, get_owned_quest

router = APIRouter(prefix="/quests", tags=["Quests"])


@router.post("", response_model=QuestResponse, status_code=status.HTTP_201_CREATED)
def create_quest(body: StandaloneQuestCreate, db: Database, user: CurrentUser) -> QuestResponse:
    quest = Quest(user_id=user.id, **body.model_dump())
    validate_schedule(quest)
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
    validate_schedule(quest)
    response = QuestResponse.model_validate(quest)
    db.commit()
    return response


@router.post("/{quest_id}/complete")
def complete_quest(quest_id: QuestId, db: Database, user: CurrentUser) -> QuestCompletion:
    return complete_owned_quest(quest_id, db, user)


@router.delete("/{quest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quest(quest_id: QuestId, db: Database, user: CurrentUser) -> Response:
    db.delete(get_owned_quest(db, user, quest_id, lock=True))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
