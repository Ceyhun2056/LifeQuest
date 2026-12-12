"""Groq transport for LifeQuest structured generation."""

import json
import os

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException

from app.config import ENV_FILE
from app.monitoring.metrics import metrics

DEFAULT_MODEL = "openai/gpt-oss-20b"
CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"


def request_json(instruction: str, context: dict, schema: dict) -> str:
    load_dotenv(ENV_FILE)
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL", "").strip() or DEFAULT_MODEL
    if not api_key:
        metrics.record_ai_request("not_configured")
        raise HTTPException(503, "AI generation is not configured.")

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": instruction},
            {"role": "user", "content": json.dumps(context)},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "lifequest_result", "strict": True, "schema": schema},
        },
        "max_completion_tokens": 4096,
    }

    try:
        response = httpx.post(
            CHAT_COMPLETIONS_URL,
            headers={"Authorization": f"Bearer {api_key}"},
            json=payload,
            timeout=20.0,
        )
        response.raise_for_status()
    except httpx.TimeoutException:
        metrics.record_ai_request("timeout")
        raise HTTPException(504, "AI generation timed out. Try again.") from None
    except httpx.HTTPStatusError as error:
        code = error.response.status_code
        metrics.record_ai_request("http_error", code)
        if code == 429 or code >= 500:
            raise HTTPException(503, "AI generation is temporarily unavailable. Try again.") from None
        raise HTTPException(502, "AI generation failed. Try again.") from None
    except httpx.RequestError:
        metrics.record_ai_request("network_error")
        raise HTTPException(502, "AI generation failed. Try again.") from None

    try:
        choice = response.json()["choices"][0]
        if choice["finish_reason"] != "stop":
            raise ValueError("Generation did not finish")
        result = choice["message"]["content"]
        if not result.strip():
            raise ValueError("Empty generation result")
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        metrics.record_ai_request("invalid_response")
        raise HTTPException(502, "The AI did not return a usable response. Try again.") from None

    metrics.record_ai_request("ok")
    return result
