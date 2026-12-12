"""Validation and provider response schemas shared by AI actions."""

from datetime import date
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.quests.schemas import Difficulty, Title
from app.validation import reject_null_characters

DRAFT_QUEST_SCHEMA = {
    "type": "object",
    "required": ["title", "description", "difficulty", "due_date"],
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "difficulty": {"type": "string", "enum": ["easy", "medium", "hard"]},
        "due_date": {"type": "string", "format": "date"},
    },
}
DRAFT_SCHEMA = {
    "type": "object",
    "required": ["title", "quests"],
    "properties": {
        "title": {"type": "string"},
        "quests": {"type": "array", "minItems": 1, "maxItems": 8, "items": DRAFT_QUEST_SCHEMA},
    },
}


class DraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    goal: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
    target_date: date | None = None

    @field_validator("goal")
    @classmethod
    def clean_goal(cls, value: str) -> str:
        return reject_null_characters(value)


class DraftQuest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    difficulty: Difficulty
    due_date: date

    @field_validator("title", "description")
    @classmethod
    def clean_text(cls, value: str) -> str:
        return reject_null_characters(value)


class GeneratedDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    quests: list[DraftQuest] = Field(min_length=1, max_length=8)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        return reject_null_characters(value)


class QuestlineDraft(GeneratedDraft):
    goal: str
