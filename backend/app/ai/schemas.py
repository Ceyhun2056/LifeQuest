"""Validation and provider response schemas shared by AI actions."""

from datetime import date
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.quests.schemas import Difficulty, Title
from app.validation import reject_null_characters

# Groq constrains the structure. The response models below validate dates and counts.
DRAFT_QUEST_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["title", "description", "difficulty", "due_date"],
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "difficulty": {"type": "string", "enum": ["easy", "medium", "hard"]},
        "due_date": {"type": "string", "description": "Calendar date in YYYY-MM-DD format"},
    },
}
DRAFT_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["title", "quests"],
    "properties": {
        "title": {"type": "string"},
        "quests": {"type": "array", "items": DRAFT_QUEST_SCHEMA},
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
