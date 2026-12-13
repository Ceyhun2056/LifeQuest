"""Telegram Bot API transport with credential-safe error messages."""

import re

import httpx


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
        self.reply(self.chat_id, message)

    def reply(self, chat_id: str | int, message: str) -> None:
        self.call("sendMessage", {"chat_id": chat_id, "text": message})

    def updates(self, allowed: list[str], **options) -> list[dict]:
        updates = self.call("getUpdates", {"allowed_updates": allowed, **options})
        if not isinstance(updates, list):
            raise TelegramError("Telegram did not return usable updates.")
        return [update for update in updates if isinstance(update, dict)]

    def set_chat_commands(self, chat_id: int, commands: list[dict[str, str]]) -> None:
        self.call("setMyCommands", {
            "scope": {"type": "chat", "chat_id": chat_id},
            "commands": commands,
        })

    def channel_ids(self) -> set[int]:
        updates = self.updates(["channel_post", "my_chat_member"])
        return {
            chat["id"]
            for update in updates
            for event in ("channel_post", "my_chat_member")
            if (chat := update.get(event, {}).get("chat", {})).get("type") == "channel"
            and isinstance(chat.get("id"), int)
        }
