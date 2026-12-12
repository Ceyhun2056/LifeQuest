"""Shared path for local backend configuration."""

from pathlib import Path

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
