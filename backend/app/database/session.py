"""Connection configuration and request-scoped SQLAlchemy sessions."""

import os
from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from dotenv import load_dotenv
from fastapi import Depends
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import ENV_FILE


class Base(DeclarativeBase):
    pass


def database_url() -> str:
    load_dotenv(ENV_FILE)
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("Set DATABASE_URL in the environment or backend/.env.")
    return url


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    return create_engine(database_url(), pool_pre_ping=True)


def get_session() -> Iterator[Session]:
    with Session(get_engine()) as session:
        yield session


Database = Annotated[Session, Depends(get_session)]
