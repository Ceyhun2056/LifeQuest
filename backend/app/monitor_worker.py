"""Run independently of FastAPI with python -m app.monitor_worker."""

import argparse
import logging
import os
import re
from dataclasses import dataclass
from time import monotonic, sleep

import httpx
from dotenv import load_dotenv
from pydantic import ValidationError

from app.monitoring import ENV_FILE, MetricsSnapshot

logger = logging.getLogger("lifequest.monitor_worker")
POLL_INTERVAL = 30
DATABASE_INTERVAL = 60
ALERT_COOLDOWN = 300


class TelegramError(RuntimeError):
    pass


class Telegram:
    def __init__(self, client: httpx.Client, token: str, chat_id: str):
        if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+", token):
            raise ValueError("Set TELEGRAM_BOT_TOKEN to your BotFather token.")
        self.client = client
        self.base_url = f"https://api.telegram.org/bot{token}"
        self.chat_id = chat_id

    def call(self, method: str, payload: dict):
        try:
            response = self.client.post(f"{self.base_url}/{method}", json=payload)
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict) or body.get("ok") is not True or "result" not in body:
                raise ValueError()
            return body["result"]
        except httpx.HTTPStatusError as error:
            raise TelegramError(f"Telegram returned HTTP {error.response.status_code}.") from None
        except (httpx.HTTPError, ValueError):
            raise TelegramError("Telegram did not return a usable response.") from None

    def send(self, message: str) -> None:
        self.call("sendMessage", {"chat_id": self.chat_id, "text": message})

    def channel_ids(self) -> set[int]:
        updates = self.call("getUpdates", {"allowed_updates": ["channel_post", "my_chat_member"]})
        if not isinstance(updates, list):
            raise TelegramError("Telegram did not return usable channel updates.")
        return {
            chat["id"]
            for update in updates
            for event in ("channel_post", "my_chat_member")
            if (chat := update.get(event, {}).get("chat", {})).get("type") == "channel"
            and isinstance(chat.get("id"), int)
        }


@dataclass
class Alert:
    message: str
    recovery: str
    notified: bool = False
    last_alert_at: float = float("-inf")

    def update(self, failing: bool, send, now: float) -> None:
        if failing == self.notified:
            return
        if failing and now - self.last_alert_at < ALERT_COOLDOWN:
            return
        try:
            send(self.message if failing else self.recovery)
        except TelegramError as error:
            logger.warning("Alert delivery failed. %s", error)
            return
        self.notified = failing
        if failing:
            self.last_alert_at = now


class Monitor:
    def __init__(self, client: httpx.Client, base_url: str, token: str, send, clock=monotonic):
        self.client = client
        self.base_url = base_url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}"}
        self.send = send
        self.clock = clock
        self.health_failures = 0
        self.database_failures = 0
        self.previous_metrics: MetricsSnapshot | None = None
        self.quest_pending = False
        self.health_alert = Alert(
            "[CRITICAL] LifeQuest backend unavailable: 3 failed health checks.",
            "[RECOVERED] LifeQuest backend is available again.",
        )
        self.database_alert = Alert(
            "[CRITICAL] LifeQuest database connection failed.",
            "[RECOVERED] LifeQuest database is reachable again.",
        )
        self.http_alert = Alert(
            "[ALERT] LifeQuest API: 5+ server errors in 5 minutes.",
            "[RECOVERED] LifeQuest API error count is below the alert threshold.",
        )
        self.gemini_alert = Alert(
            "[WARNING] LifeQuest AI: 3 consecutive requests failed.",
            "[RECOVERED] LifeQuest AI failure count is below the alert threshold.",
        )
        self.quest_alert = Alert(
            "[ERROR] LifeQuest quest-completion transaction failed.",
            "[RECOVERED] No new LifeQuest quest-completion transaction failures.",
        )

    def _is_healthy(self, path: str) -> bool:
        try:
            response = self.client.get(self.base_url + path)
            response.raise_for_status()
            body = response.json()
            return isinstance(body, dict) and body.get("status") == "ok"
        except (httpx.HTTPError, ValueError):
            return False

    def poll_database(self) -> None:
        self.database_failures = 0 if self._is_healthy("/health/db") else self.database_failures + 1
        self.database_alert.update(self.database_failures >= 2, self.send, self.clock())

    def poll_api(self) -> None:
        self.health_failures = 0 if self._is_healthy("/health") else self.health_failures + 1
        self.health_alert.update(self.health_failures >= 3, self.send, self.clock())

        try:
            response = self.client.get(self.base_url + "/metrics", headers=self.headers)
            response.raise_for_status()
            current = MetricsSnapshot.model_validate_json(response.content)
        except (httpx.HTTPError, ValidationError):
            logger.warning("Could not read monitoring metrics. Check the API and MONITOR_METRICS_TOKEN.")
            return

        previous = self.previous_metrics
        new_instance = previous is None or previous.instance_id != current.instance_id
        baseline = 0 if new_instance else previous.quest_completion_failures
        new_failure = current.quest_completion_failures > baseline
        # Keep a detected transaction failure pending if Telegram was unreachable or on cooldown.
        self.quest_pending = new_failure or self.quest_pending
        now = self.clock()
        self.http_alert.update(current.http_5xx_last_5m >= 5, self.send, now)
        self.gemini_alert.update(current.gemini_consecutive_failures >= 3, self.send, now)
        self.quest_alert.update(self.quest_pending, self.send, now)
        if self.quest_alert.notified:
            self.quest_pending = False
        self.previous_metrics = current

    def run(self) -> None:
        logger.info("LifeQuest monitoring worker started.")
        next_api = next_database = self.clock()
        while True:
            if self.clock() >= next_api:
                next_api += POLL_INTERVAL
                self.poll_api()
                if next_api <= self.clock():
                    next_api = self.clock() + POLL_INTERVAL
            if self.clock() >= next_database:
                next_database += DATABASE_INTERVAL
                self.poll_database()
                if next_database <= self.clock():
                    next_database = self.clock() + DATABASE_INTERVAL
            sleep(max(0, min(next_api, next_database) - self.clock()))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--find-channel", action="store_true", help="List channel IDs from recent bot updates.")
    mode.add_argument("--test-alert", action="store_true", help="Send one Telegram test alert and exit.")
    args = parser.parse_args()
    load_dotenv(ENV_FILE)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # Telegram embeds the credential in the request URL. Avoid HTTP client request logs.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    token = os.getenv("MONITOR_METRICS_TOKEN", "").strip()
    if not args.find_channel and not chat_id:
        parser.error("Set TELEGRAM_CHAT_ID.")
    if not (args.find_channel or args.test_alert) and not token:
        parser.error("Set MONITOR_METRICS_TOKEN for the API and worker.")
    try:
        with httpx.Client(timeout=5.0) as client:
            telegram = Telegram(client, os.getenv("TELEGRAM_BOT_TOKEN", "").strip(), chat_id)
            if args.find_channel:
                channel_ids = telegram.channel_ids()
                if not channel_ids:
                    raise TelegramError("No channel ID found. Post a message in the channel and try again.")
                for channel_id in sorted(channel_ids):
                    print(channel_id)
            elif args.test_alert:
                telegram.send("[TEST] LifeQuest Telegram monitoring is connected.")
                print("Telegram test alert sent.")
            else:
                url = os.getenv("MONITOR_API_URL", "http://127.0.0.1:8000").strip()
                Monitor(client, url, token, telegram.send).run()
    except (TelegramError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    except KeyboardInterrupt:
        return


if __name__ == "__main__":
    main()
