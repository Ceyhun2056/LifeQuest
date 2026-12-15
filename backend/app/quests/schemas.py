"""Shared quest data contracts used by manual quests and AI drafts."""

from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import Path
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.progress.badges import Achievement
from app.progress.service import ProgressResponse
from app.validation import reject_null_characters

QuestId = Annotated[int, Path(gt=0, le=2_147_483_647)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Difficulty = Literal["easy", "medium", "hard"]
Repeat = Literal["daily", "weekly"]


class QuestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    difficulty: Difficulty
    description: str | None = None
    due_at: AwareDatetime | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def reject_null_characters(cls, value: object) -> object:
        return reject_null_characters(value)


class StandaloneQuestCreate(QuestCreate):
    repeat: Repeat | None = None


class QuestUpdate(StandaloneQuestCreate):
    milestone: bool = False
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
    repeat: Repeat | None
    milestone: bool
    completed_at: datetime | None
    created_at: datetime

    @field_validator("due_at", "created_at", "completed_at")
    @classmethod
    def to_utc(cls, value: datetime | None) -> datetime | None:
        return value.astimezone(timezone.utc) if value is not None else None


class QuestCompletion(BaseModel):
    quest: QuestResponse
    progress: ProgressResponse
    xp_awarded: int = 0
    unlocked_achievements: list[Achievement] = Field(default_factory=list)
    leveled_up: bool = False
    next_quest: QuestResponse | None = None
