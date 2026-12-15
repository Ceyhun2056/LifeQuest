"""Owner-scoped questline lookups and ordered membership changes."""

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database.models import Quest, Questline, User
from app.questlines.schemas import QuestlineResponse, QuestlineSummary
from app.quests.schemas import QuestResponse


def summary(questline: Questline, total: int, completed: int) -> QuestlineSummary:
    return QuestlineSummary(
        id=questline.id,
        title=questline.title,
        goal=questline.goal,
        created_at=questline.created_at,
        total_quests=total,
        completed_quests=completed,
    )


def details(db: Session, questline: Questline) -> QuestlineResponse:
    query = select(Quest).where(
        Quest.questline_id == questline.id, Quest.user_id == questline.user_id
    ).order_by(Quest.position)
    quests = [QuestResponse.model_validate(quest) for quest in db.scalars(query)]
    counts = summary(questline, len(quests), sum(quest.completed_at is not None for quest in quests))
    return QuestlineResponse(**counts.model_dump(), quests=quests)


def get_owned_questline(
    db: Session, user: User, questline_id: int, *, lock: bool = False
) -> Questline:
    query = select(Questline).where(Questline.id == questline_id, Questline.user_id == user.id)
    questline = db.scalar(query.with_for_update() if lock else query)
    if questline is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Questline not found.")
    return questline


def set_membership(db: Session, questline: Questline, quest_ids: list[int]) -> None:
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

    if any(quest.repeat for quest in selected):
        raise HTTPException(status.HTTP_409_CONFLICT, "Recurring quests cannot join a questline.")

    # Clear old positions before assigning new ones to allow swaps under the unique constraint.
    for quest in by_id.values():
        if quest.questline_id == questline.id:
            quest.questline_id = None
            quest.position = None
            if quest.id not in quest_ids:
                quest.milestone = False
    # Clear milestones while the selected quests are temporarily detached.
    milestones = {quest.id for quest in selected if quest.milestone}
    for quest in selected:
        quest.milestone = False
    db.flush()

    for position, quest in enumerate(selected, 1):
        quest.questline_id = questline.id
        quest.position = position
        quest.milestone = quest.id in milestones
