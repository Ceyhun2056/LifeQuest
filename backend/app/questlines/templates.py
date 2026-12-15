"""Editable starter plans for common questlines."""

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from app.accounts.session import CurrentUser
from app.questlines.schemas import QuestlineStepCreate

router = APIRouter(prefix="/questline-templates", tags=["Questlines"])


class QuestlineTemplate(BaseModel):
    id: Literal["study", "assignment", "group"]
    title: str
    goal: str
    quests: list[QuestlineStepCreate]


TEMPLATES = (
    QuestlineTemplate(
        id="study", title="Study for an exam", goal="Plan practice and review.",
        quests=[
            QuestlineStepCreate(title="List the topics", difficulty="easy"),
            QuestlineStepCreate(title="Solve a timed practice set", difficulty="hard", milestone=True),
            QuestlineStepCreate(title="Review mistakes and weak topics", difficulty="medium"),
        ],
    ),
    QuestlineTemplate(
        id="assignment", title="Finish an assignment", goal="Go from brief to submission.",
        quests=[
            QuestlineStepCreate(title="Read the brief and list requirements", difficulty="easy"),
            QuestlineStepCreate(title="Prepare a first draft", difficulty="hard", milestone=True),
            QuestlineStepCreate(title="Check the rubric and submit", difficulty="medium"),
        ],
    ),
    QuestlineTemplate(
        id="group", title="Run a group project", goal="Organize work as a team.",
        quests=[
            QuestlineStepCreate(title="Agree on roles and deadlines", difficulty="medium"),
            QuestlineStepCreate(title="Review the first version together", difficulty="hard", milestone=True),
            QuestlineStepCreate(title="Merge and deliver the project", difficulty="medium"),
        ],
    ),
)


@router.get("")
def list_templates(user: CurrentUser) -> tuple[QuestlineTemplate, ...]:
    return TEMPLATES
