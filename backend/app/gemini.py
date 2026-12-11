import json
import os
import re
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException

from app.monitoring import metrics
DEFAULT_MODEL = "gemini-3.1-flash-lite"
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


def request_json(instruction: str, context: dict, schema: dict) -> str:
    load_dotenv(ENV_FILE)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_MODEL
    if not api_key or not re.fullmatch(r"[a-zA-Z0-9._-]+", model):
        metrics.record_gemini("not_configured")
        raise HTTPException(503, "AI generation is not configured.")

    payload = {
        "systemInstruction": {"parts": [{"text": instruction}]},
        "contents": [{"parts": [{"text": json.dumps(context)}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
            "maxOutputTokens": 4096,
        },
    }

    try:
        response = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": api_key},
            json=payload,
            timeout=20.0,
        )
        response.raise_for_status()
    except httpx.TimeoutException:
        metrics.record_gemini("timeout")
        raise HTTPException(504, "AI generation timed out. Try again.") from None
    except httpx.HTTPStatusError as error:
        code = error.response.status_code
        metrics.record_gemini("http_error", code)
        if code == 429 or code >= 500:
            raise HTTPException(503, "AI generation is temporarily unavailable. Try again.") from None
        raise HTTPException(502, "AI generation failed. Try again.") from None
    except httpx.RequestError:
        metrics.record_gemini("network_error")
        raise HTTPException(502, "AI generation failed. Try again.") from None

    try:
        candidate = response.json()["candidates"][0]
        if candidate["finishReason"] != "STOP":
            raise ValueError("Generation did not finish")
        parts = candidate["content"]["parts"]
        result = "".join(part["text"] for part in parts if not part.get("thought"))
        if not result.strip():
            raise ValueError("Empty generation result")
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        metrics.record_gemini("invalid_response")
        raise HTTPException(502, "The AI did not return a usable response. Try again.") from None

    metrics.record_gemini("ok")
    return result
