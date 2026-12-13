"""Read backend health and metrics without changing alert state."""

import httpx

from app.monitoring.metrics import MetricsSnapshot


def is_healthy(client: httpx.Client, base_url: str, path: str) -> bool:
    try:
        response = client.get(base_url + path)
        response.raise_for_status()
        body = response.json()
        return isinstance(body, dict) and body.get("status") == "ok"
    except (httpx.HTTPError, ValueError):
        return False


def read_metrics(client: httpx.Client, base_url: str, token: str) -> MetricsSnapshot:
    response = client.get(base_url + "/metrics", headers={"Authorization": f"Bearer {token}"})
    response.raise_for_status()
    return MetricsSnapshot.model_validate_json(response.content)
