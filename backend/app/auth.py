from datetime import datetime, timedelta, timezone
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import AccountSession, User, UserProgress

router = APIRouter(prefix="/auth", tags=["Accounts"])
hasher = PasswordHasher(memory_cost=19 * 1024, time_cost=2, parallelism=1)
dummy_hash = hasher.hash(token_urlsafe(32))
session_duration = timedelta(hours=8)
bearer = HTTPBearer(auto_error=False)
Database = Annotated[Session, Depends(get_session)]
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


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


def token_digest(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def current_session(credentials: Credentials, db: Database) -> AccountSession:
    if credentials is None or len(credentials.credentials) != 43:
        raise unauthorized("A valid session is required.")

    session = db.get(AccountSession, token_digest(credentials.credentials))
    if session is None or session.expires_at <= datetime.now(timezone.utc):
        raise unauthorized("A valid session is required.")
    return session


def get_current_user(
    session: Annotated[AccountSession, Depends(current_session)], db: Database
) -> User:
    user = db.get(User, session.user_id)
    if user is None:
        raise unauthorized("A valid session is required.")
    return user


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: Registration, db: Database) -> Account:
    email = body.email.lower()
    user_id = db.scalar(
        insert(User)
        .values(email=email, password_hash=hasher.hash(body.password.get_secret_value()))
        .on_conflict_do_nothing(index_elements=[User.email])
        .returning(User.id)
    )
    if user_id is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account already exists for this email.")

    db.add(UserProgress(user_id=user_id))
    db.commit()
    return Account(id=user_id, email=email)


@router.post("/login")
def login(body: Login, db: Database, response: Response) -> SessionToken:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    password = body.password.get_secret_value()
    try:
        hasher.verify(user.password_hash if user else dummy_hash, password)
    except VerifyMismatchError:
        raise unauthorized("Invalid email or password.") from None
    if user is None:
        raise unauthorized("Invalid email or password.")

    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hasher.hash(password)

    token = token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + session_duration
    db.add(AccountSession(token_hash=token_digest(token), user_id=user.id, expires_at=expires_at))
    db.commit()

    response.headers["Cache-Control"] = "no-store"
    return SessionToken(access_token=token, expires_at=expires_at)


@router.get("/me", response_model=Account)
def get_account(user: Annotated[User, Depends(get_current_user)]) -> User:
    return user


@router.patch("/me", response_model=Account)
def update_avatar(body: AvatarUpdate, db: Database, user: Annotated[User, Depends(get_current_user)]) -> Account:
    user.avatar = body.avatar
    profile = Account.model_validate(user)
    db.commit()
    return profile


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: Annotated[AccountSession, Depends(current_session)], db: Database) -> Response:
    db.delete(session)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
