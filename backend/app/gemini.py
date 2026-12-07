import json
import logging
import os
import re
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException

logger = logging.getLogger(__name__)
DEFAULT_MODEL = "gemini-3.1-flash-lite"
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


def request_json(instruction: str, context: dict, schema: dict) -> str:
    load_dotenv(ENV_FILE)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_MODEL
    if not api_key or not re.fullmatch(r"[a-zA-Z0-9._-]+", model):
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
        logger.warning("Gemini generation timed out")
        raise HTTPException(504, "AI generation timed out. Try again.") from None
    except httpx.HTTPStatusError as error:
        code = error.response.status_code
        logger.warning("Gemini generation failed (HTTP %d)", code)
        if code == 429 or code >= 500:
            raise HTTPException(503, "AI generation is temporarily unavailable. Try again.") from None
        raise HTTPException(502, "AI generation failed. Try again.") from None
    except httpx.RequestError:
        logger.warning("Gemini generation could not reach the provider")
        raise HTTPException(502, "AI generation failed. Try again.") from None

    try:
        candidate = response.json()["candidates"][0]
        if candidate["finishReason"] != "STOP":
            raise ValueError("Generation did not finish")
        parts = candidate["content"]["parts"]
        return "".join(part["text"] for part in parts if not part.get("thought"))
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        logger.warning("Gemini returned an unusable response")
        raise HTTPException(502, "The AI did not return a usable response. Try again.") from None
