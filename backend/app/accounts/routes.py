"""Account registration, login, profile updates, and logout."""

from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.accounts.schemas import Account, AvatarUpdate, Login, Registration, SessionToken
from app.accounts.session import CurrentUser, current_session, token_digest, unauthorized
from app.database.models import AccountSession, User, UserProgress
from app.database.session import Database

router = APIRouter(prefix="/auth", tags=["Accounts"])
hasher = PasswordHasher(memory_cost=19 * 1024, time_cost=2, parallelism=1)
# Verify a hash for unknown users too so both login paths perform password verification.
dummy_hash = hasher.hash(token_urlsafe(32))
session_duration = timedelta(hours=8)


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
def get_account(user: CurrentUser) -> User:
    return user


@router.patch("/me", response_model=Account)
def update_avatar(body: AvatarUpdate, db: Database, user: CurrentUser) -> Account:
    user.avatar = body.avatar
    profile = Account.model_validate(user)
    db.commit()
    return profile


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: Annotated[AccountSession, Depends(current_session)], db: Database) -> Response:
    db.delete(session)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
