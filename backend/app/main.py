"""FastAPI composition root and cross-cutting HTTP middleware."""

from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.progress.achievements import router as achievements_router
from app.accounts.preferences import router as preferences_router
from app.accounts.routes import router as auth_router
from app.progress.journal import router as journal_router
from app.monitoring.metrics import metrics
from app.monitoring.routes import router as monitoring_router
from app.progress.routes import router as progress_router
from app.ai.recommendations import router as quest_recommendations_router
from app.ai.drafts import router as questline_draft_router
from app.planning.routes import router as planner_router
from app.questlines.templates import router as templates_router
from app.questlines.routes import router as questline_router
from app.quests.routes import router as quest_router


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"


app = FastAPI(
    title="LifeQuest API",
    description="Backend for the LifeQuest productivity app.",
    version="0.1.0",
)

app.include_router(monitoring_router)
app.include_router(auth_router)
app.include_router(preferences_router)
app.include_router(planner_router)
app.include_router(templates_router)
app.include_router(journal_router)
app.include_router(quest_router)
app.include_router(questline_router)
app.include_router(progress_router)
app.include_router(achievements_router)
app.include_router(questline_draft_router)
app.include_router(quest_recommendations_router)


@app.middleware("http")
async def observe_http_errors(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception:
        route = getattr(request.scope.get("route"), "path", "unmatched")
        metrics.record_http_error(500, route)
        raise
    if response.status_code >= 400:
        route = getattr(request.scope.get("route"), "path", "unmatched")
        metrics.record_http_error(response.status_code, route)
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    if not request.url.path.startswith(("/auth/", "/ai/")):
        return await request_validation_exception_handler(request, error)

    # Validation errors include rejected input by default. Keep credentials and AI inputs out of responses.
    detail = [{key: item[key] for key in ("loc", "msg", "type")} for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.get("/health", response_model=HealthResponse, tags=["Monitoring"])
def health() -> HealthResponse:
    """Report that the API process is reachable."""
    return HealthResponse()
