"""Bearer-session lookup shared by protected routes."""

from datetime import datetime, timezone
from hashlib import sha256
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database.models import AccountSession, User
from app.database.session import Database

bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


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


CurrentUser = Annotated[User, Depends(get_current_user)]
