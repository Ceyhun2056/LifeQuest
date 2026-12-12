from typing import Annotated

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import func, select, update

from app.accounts.session import CurrentUser
from app.database.models import Quest, Questline
from app.database.session import Database
from app.questlines.schemas import QuestlineCreate, QuestlineResponse, QuestlineSummary, QuestlineUpdate, QuestMembership
from app.questlines.service import details, get_owned_questline, set_membership, summary
from app.quests.schemas import QuestId

router = APIRouter(prefix="/questlines", tags=["Questlines"])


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
        .values(questline_id=None, position=None, milestone=False)
    )
    db.delete(questline)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
