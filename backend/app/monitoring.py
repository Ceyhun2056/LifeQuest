import json
import logging
import os
from collections import deque
from hmac import compare_digest
from pathlib import Path
from threading import Lock
from time import monotonic
from typing import Annotated, Literal
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, NonNegativeInt
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db import get_engine

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
logger = logging.getLogger("uvicorn.error.lifequest.monitoring")
router = APIRouter(tags=["Monitoring"])
bearer = HTTPBearer(auto_error=False)


def log_event(event: str, level: int = logging.INFO, **fields: str | int) -> None:
    logger.log(level, "%s", json.dumps({"event": event, **fields}))


class MetricsSnapshot(BaseModel):
    instance_id: str
    http_5xx_last_5m: NonNegativeInt
    gemini_consecutive_failures: NonNegativeInt
    quest_completion_failures: NonNegativeInt


class MonitoringMetrics:
    def __init__(self, clock=monotonic):
        self._clock = clock
        self._lock = Lock()
        self._instance_id = uuid4().hex
        self._server_errors = deque()
        self._gemini_failures = 0
        self._completion_failures = 0

    def record_http_error(self, status: int, route: str) -> None:
        if status >= 500:
            with self._lock:
                now = self._clock()
                self._expire_errors(now)
                self._server_errors.append(now)
        log_event("http_error", logging.WARNING, status=status, route=route)

    def record_gemini(self, outcome: str, status: int | None = None) -> None:
        if outcome != "not_configured":
            with self._lock:
                self._gemini_failures = 0 if outcome == "ok" else self._gemini_failures + 1
        fields = {} if status is None else {"status": status}
        log_event("gemini_request", logging.INFO if outcome == "ok" else logging.WARNING, outcome=outcome, **fields)

    def record_completion_failure(self) -> None:
        with self._lock:
            self._completion_failures += 1
        log_event("quest_completion_failed", logging.ERROR)

    def _expire_errors(self, now: float) -> None:
        while self._server_errors and self._server_errors[0] <= now - 300:
            self._server_errors.popleft()

    def snapshot(self) -> MetricsSnapshot:
        with self._lock:
            self._expire_errors(self._clock())
            return MetricsSnapshot(
                instance_id=self._instance_id,
                http_5xx_last_5m=len(self._server_errors),
                gemini_consecutive_failures=self._gemini_failures,
                quest_completion_failures=self._completion_failures,
            )


metrics = MonitoringMetrics()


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
