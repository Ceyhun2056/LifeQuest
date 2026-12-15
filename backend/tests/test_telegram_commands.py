import json
from unittest import TestCase

import httpx

from app.monitoring.commands import CommandListener, find_admin_ids, parse_admin_ids, status_message
from app.monitoring.metrics import MonitoringMetrics
from app.monitoring.telegram import Telegram


def message(update_id: int, user_id: int, text: str, chat_type: str = "private") -> dict:
    return {
        "update_id": update_id,
        "message": {
            "chat": {"type": chat_type, "id": user_id},
            "from": {"id": user_id, "is_bot": False},
            "text": text,
        },
    }


class TelegramCommandTests(TestCase):
    def test_only_allowlisted_private_commands_can_reply_or_post_to_channel(self):
        updates = [
            message(1, 20, "/status"),
            message(2, 10, "/testalert", "group"),
            message(3, 10, "/start"),
            message(4, 10, "/help"),
            message(5, 10, "/status"),
            message(6, 20, "/testalert"),
            message(7, 10, "/testalert"),
            message(8, 10, "/testalert"),
        ]
        requests = []

        def serve(request: httpx.Request) -> httpx.Response:
            method = request.url.path.rsplit("/", 1)[-1]
            data = json.loads(request.content)
            requests.append((method, data))
            return httpx.Response(200, json={"ok": True, "result": updates if method == "getUpdates" else True})

        with httpx.Client(transport=httpx.MockTransport(serve)) as client:
            bot = Telegram(client, "123:fixture", "-100456")
            listener = CommandListener(bot, {10}, lambda: "Status fixture", clock=lambda: 10)
            listener.poll()
            listener.poll()

        polls = [data for method, data in requests if method == "getUpdates"]
        self.assertEqual([poll["offset"] for poll in polls], [0, 9])
        menu = next(data for method, data in requests if method == "setMyCommands")
        self.assertEqual(menu["scope"], {"type": "chat", "chat_id": 10})
        self.assertEqual([item["command"] for item in menu["commands"]], ["start", "help", "status", "testalert"])
        replies = [data for method, data in requests if method == "sendMessage"]
        self.assertEqual([reply["chat_id"] for reply in replies], [10, 10, 10, "-100456", 10, 10])
        self.assertEqual(replies[2]["text"], "Status fixture")
        self.assertIn("[TEST]", replies[3]["text"])
        self.assertIn("recently", replies[-1]["text"])

    def test_find_users_returns_private_start_senders_and_checks_allowlist_format(self):
        def serve(request):
            return httpx.Response(200, json={"ok": True, "result": [
                message(1, 20, "/start"), message(2, 10, "/start", "group"), message(3, 30, "/help"),
            ]})

        with httpx.Client(transport=httpx.MockTransport(serve)) as client:
            self.assertEqual(find_admin_ids(Telegram(client, "123:fixture", "")), {20})
        self.assertEqual(parse_admin_ids("10, 20"), {10, 20})
        for value in ("@username", "-10", "10,", "0"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_admin_ids(value)

    def test_status_distinguishes_no_groq_calls_from_successful_calls(self):
        metrics = MonitoringMetrics()

        def serve(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/metrics":
                self.assertEqual(request.headers["Authorization"], "Bearer dev")
                return httpx.Response(200, json=metrics.snapshot().model_dump())
            self.assertNotIn("Authorization", request.headers)
            return httpx.Response(200, json={"status": "ok"})

        with httpx.Client(transport=httpx.MockTransport(serve)) as client:
            metrics.record_ai_request("not_configured")
            status = status_message(client, "http://localhost", "dev")
            self.assertIn("PostgreSQL: reachable", status)
            self.assertIn("no Groq requests observed", status)
            metrics.record_ai_request("ok")
            status = status_message(client, "http://localhost", "dev")
            self.assertIn("0 consecutive failed requests", status)
