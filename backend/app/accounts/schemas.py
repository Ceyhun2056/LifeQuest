"""Public account request and response types."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr


class Registration(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=15, max_length=128)


class Login(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=1, max_length=128)


Avatar = Literal["trailkeeper", "stargazer", "rune-scholar", "grove-scout"]


class AvatarUpdate(BaseModel):
    avatar: Avatar


class Account(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    avatar: Avatar = "trailkeeper"


class SessionToken(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: datetime
