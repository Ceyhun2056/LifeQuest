"""Questline fields, membership requests, and response shapes."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.quests.schemas import QuestCreate, QuestResponse, Title
from app.validation import reject_null_characters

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
        return reject_null_characters(value)


class QuestlineStepCreate(QuestCreate):
    milestone: bool = False


class QuestlineCreate(QuestlineFields, QuestMembership):
    quest_ids: list[PositiveId] = Field(default_factory=list)
    quests: list[QuestlineStepCreate] = Field(default_factory=list)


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
