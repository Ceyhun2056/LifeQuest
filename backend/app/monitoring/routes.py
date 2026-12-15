"""Database health and authenticated metrics endpoints."""

import logging
import os
from hmac import compare_digest
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config import ENV_FILE
from app.database.session import get_engine
from app.monitoring.metrics import MetricsSnapshot, log_event, metrics

router = APIRouter(tags=["Monitoring"])
bearer = HTTPBearer(auto_error=False)


class DatabaseHealth(BaseModel):
    status: Literal["ok", "unavailable"]


@router.get("/health/db", response_model=DatabaseHealth, responses={503: {"model": DatabaseHealth}})
def database_health():
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1"))
    except (SQLAlchemyError, RuntimeError):
        log_event("database_health", logging.WARNING, outcome="unavailable")
        return JSONResponse(status_code=503, content={"status": "unavailable"})
    log_event("database_health", outcome="ok")
    return DatabaseHealth(status="ok")


@router.get("/metrics")
def read_metrics(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> MetricsSnapshot:
    load_dotenv(ENV_FILE)
    token = os.getenv("MONITOR_METRICS_TOKEN", "").strip()
    if not token:
        raise HTTPException(503, "Monitoring metrics are not configured.")
    if credentials is None or not compare_digest(credentials.credentials.encode(), token.encode()):
        raise HTTPException(401, "Invalid monitoring credentials.", headers={"WWW-Authenticate": "Bearer"})
    return metrics.snapshot()
