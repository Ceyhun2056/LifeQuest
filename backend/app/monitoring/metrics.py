"""Thread-safe counters and structured monitoring events."""

import json
import logging
from collections import deque
from threading import Lock
from time import monotonic
from uuid import uuid4

from pydantic import BaseModel, NonNegativeInt

logger = logging.getLogger("uvicorn.error.lifequest.monitoring")


def log_event(event: str, level: int = logging.INFO, **fields: str | int) -> None:
    logger.log(level, "%s", json.dumps({"event": event, **fields}))


class MetricsSnapshot(BaseModel):
    instance_id: str
    http_5xx_last_5m: NonNegativeInt
    # Preserve the metrics field used by existing Telegram workers.
    gemini_consecutive_failures: NonNegativeInt
    quest_completion_failures: NonNegativeInt
    ai_requests_observed: NonNegativeInt | None = None


class MonitoringMetrics:
    def __init__(self, clock=monotonic):
        self._clock = clock
        self._lock = Lock()
        self._instance_id = uuid4().hex
        self._server_errors = deque()
        self._ai_failures = 0
        self._ai_requests_observed = 0
        self._completion_failures = 0

    def record_http_error(self, status: int, route: str) -> None:
        if status >= 500:
            with self._lock:
                now = self._clock()
                self._expire_errors(now)
                self._server_errors.append(now)
        log_event("http_error", logging.WARNING, status=status, route=route)

    def record_ai_request(self, outcome: str, status: int | None = None) -> None:
        if outcome != "not_configured":
            with self._lock:
                self._ai_requests_observed += 1
                self._ai_failures = 0 if outcome == "ok" else self._ai_failures + 1
        fields = {} if status is None else {"status": status}
        log_event("groq_request", logging.INFO if outcome == "ok" else logging.WARNING, outcome=outcome, **fields)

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
                gemini_consecutive_failures=self._ai_failures,
                quest_completion_failures=self._completion_failures,
                ai_requests_observed=self._ai_requests_observed,
            )


metrics = MonitoringMetrics()
