"""Private Telegram commands for the LifeQuest monitoring team."""

import logging
from collections.abc import Callable
from threading import Event
from time import monotonic

import httpx

from app.monitoring.checks import is_healthy, read_metrics
from app.monitoring.telegram import Telegram, TelegramError

logger = logging.getLogger("lifequest.monitor_worker")
TEST_MESSAGE = "[TEST] LifeQuest Telegram monitoring is connected."
TEST_COOLDOWN = 60
POLL_INTERVAL = 2
COMMANDS = {
    "start": "Open the LifeQuest Monitor menu",
    "help": "List available commands",
    "status": "Check the backend, PostgreSQL and Groq",
    "testalert": "Send a test message to the team channel",
}
HELP = "\n".join(f"/{name} — {description}" for name, description in COMMANDS.items())


def parse_admin_ids(value: str) -> set[int]:
    if not value.strip():
        return set()
    parts = [part.strip() for part in value.split(",")]
    if any(not part.isascii() or not part.isdecimal() or int(part) <= 0 for part in parts):
        raise ValueError("Set TELEGRAM_ADMIN_IDS to comma-separated positive Telegram user IDs.")
    return {int(part) for part in parts}


def private_command(update: dict) -> tuple[int, str] | None:
    message = update.get("message")
    if not isinstance(message, dict):
        return None
    chat, sender, text = message.get("chat"), message.get("from"), message.get("text")
    if not (
        isinstance(chat, dict) and chat.get("type") == "private"
        and isinstance(sender, dict) and not sender.get("is_bot")
        and type(sender.get("id")) is int and sender["id"] == chat.get("id")
        and isinstance(text, str) and text.startswith("/")
    ):
        return None
    return sender["id"], text.split(maxsplit=1)[0].split("@", 1)[0][1:].lower()


def find_admin_ids(telegram: Telegram) -> set[int]:
    """Read recent private commands without logging any chat contents."""
    return {
        command[0] for update in telegram.updates(["message"])
        if (command := private_command(update)) is not None and command[1] == "start"
    }


def status_message(client: httpx.Client, base_url: str, token: str) -> str:
    api = "online" if is_healthy(client, base_url, "/health") else "unreachable"
    try:
        metrics = read_metrics(client, base_url, token)
    except (httpx.HTTPError, ValueError):
        groq = "metrics unavailable"
    else:
        if metrics.ai_requests_observed is None:
            groq = "request history unavailable"
        elif metrics.ai_requests_observed == 0:
            groq = "no Groq requests observed"
        else:
            groq = f"{metrics.gemini_consecutive_failures} consecutive failed requests"
    database = (
        ("reachable" if is_healthy(client, base_url, "/health/db") else "health check unavailable")
        if api == "online" else "check unavailable"
    )
    return f"LifeQuest status\nBackend: {api}\nPostgreSQL: {database}\nGroq: {groq}"


class CommandListener:
    def __init__(self, telegram: Telegram, admin_ids: set[int], status: Callable[[], str], clock=monotonic):
        self.telegram = telegram
        self.admin_ids = admin_ids
        self.status = status
        self.clock = clock
        self.offset = 0
        self.last_test_at = float("-inf")

    def _reply(self, chat_id: int, command: str) -> None:
        if command == "start":
            try:
                self.telegram.set_chat_commands(chat_id, [
                    {"command": name, "description": description}
                    for name, description in COMMANDS.items()
                ])
            except TelegramError as error:
                logger.warning("Could not register the Telegram command menu. %s", error)
            self.telegram.reply(chat_id, f"Welcome to LifeQuest Monitor.\n\n{HELP}")
        elif command == "help":
            self.telegram.reply(chat_id, HELP)
        elif command == "status":
            self.telegram.reply(chat_id, self.status())
        elif command == "testalert":
            if self.clock() - self.last_test_at < TEST_COOLDOWN:
                self.telegram.reply(chat_id, "A test alert was sent recently. Try again in a minute.")
                return
            try:
                self.telegram.send(TEST_MESSAGE)
            except TelegramError:
                self.telegram.reply(chat_id, "Could not send the test alert to the configured channel.")
                return
            self.last_test_at = self.clock()
            self.telegram.reply(chat_id, "Test notification sent to the LifeQuest channel.")

    def poll(self, stop: Event | None = None) -> None:
        updates = self.telegram.updates(["message"], offset=self.offset, limit=20)
        for update in updates:
            if stop is not None and stop.is_set():
                break
            update_id = update.get("update_id")
            if type(update_id) is not int or update_id < self.offset:
                continue
            self.offset = update_id + 1
            command = private_command(update)
            if command is None or command[0] not in self.admin_ids:
                continue
            try:
                self._reply(*command)
            except TelegramError as error:
                logger.warning("Telegram command reply failed. %s", error)

    def run(self, stop: Event) -> None:
        while not stop.is_set():
            try:
                self.poll(stop)
            except TelegramError as error:
                logger.warning("Could not poll Telegram commands. %s", error)
                stop.wait(15)
            stop.wait(POLL_INTERVAL)
