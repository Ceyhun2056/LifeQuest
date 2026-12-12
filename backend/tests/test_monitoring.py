import json
from unittest import TestCase
from unittest.mock import patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app import main
from app.ai.groq import request_json
from app.monitoring.telegram import Telegram, TelegramError
from app.monitoring.worker import Alert, Monitor
from app.monitoring.metrics import MonitoringMetrics


class MonitoringTests(TestCase):
    def test_metrics_are_authenticated_and_server_error_window_expires(self):
        now = [1000]
        metrics = MonitoringMetrics(clock=lambda: now[0])
        with patch.dict("os.environ", {"MONITOR_METRICS_TOKEN": "local-test-token"}),                 patch("app.monitoring.routes.load_dotenv"), patch("app.main.metrics", metrics),                 patch("app.monitoring.routes.metrics", metrics), TestClient(main.app) as client:
            headers = {"Authorization": "Bearer local-test-token"}
            self.assertEqual(client.get("/metrics").status_code, 401)
            self.assertEqual(client.get("/metrics", headers={"Authorization": "Bearer wrong"}).status_code, 401)
            with patch("app.monitoring.routes.get_engine", side_effect=SQLAlchemyError("private fixture")),                     self.assertLogs("uvicorn.error.lifequest.monitoring") as logs:
                self.assertEqual(client.get("/health/db").status_code, 503)
            self.assertNotIn("private fixture", " ".join(logs.output))
            self.assertEqual(client.get("/metrics", headers=headers).json()["http_5xx_last_5m"], 1)
            now[0] += 300
            self.assertEqual(client.get("/metrics", headers=headers).json()["http_5xx_last_5m"], 0)

    def test_groq_failure_streak_resets_on_success(self):
        metrics = MonitoringMetrics()
        request = httpx.Request("POST", "https://example.com")
        failure = httpx.Response(429, request=request)
        success = httpx.Response(200, request=request, json={
            "choices": [{"finish_reason": "stop", "message": {"content": "{}"}}],
        })
        with (
            patch.dict("os.environ", {"GROQ_API_KEY": "local-test-key", "GROQ_MODEL": ""}),
            patch("app.ai.groq.metrics", metrics),
            patch("app.ai.groq.httpx.post", side_effect=[failure, failure, failure, success]) as provider,
        ):
            for _ in range(3):
                with self.assertRaises(HTTPException) as error:
                    request_json("instruction", {}, {})
                self.assertEqual(error.exception.status_code, 503)
            self.assertEqual(metrics.snapshot().gemini_consecutive_failures, 3)
            self.assertEqual(request_json("instruction", {}, {}), "{}")
            self.assertEqual(metrics.snapshot().gemini_consecutive_failures, 0)
            self.assertEqual(provider.call_args.kwargs["json"]["model"], "openai/gpt-oss-20b")

    def test_independent_polls_trigger_all_five_alerts_and_recover(self):
        state = dict(instance_id="api", http_5xx_last_5m=0,
                     gemini_consecutive_failures=0, quest_completion_failures=0)
        available = {"/health": False, "/health/db": False}
        messages = []

        def serve(request):
            if request.url.path == "/metrics":
                self.assertEqual(request.headers["Authorization"], "Bearer dev")
                return httpx.Response(200, json=state)
            self.assertNotIn("Authorization", request.headers)
            healthy = available[request.url.path]
            return httpx.Response(200 if healthy else 503, json={"status": "ok" if healthy else "unavailable"})

        with httpx.Client(transport=httpx.MockTransport(serve)) as client:
            monitor = Monitor(client, "http://localhost", "dev", messages.append)
            monitor.poll_api()
            monitor.poll_api()
            monitor.poll_database()
            self.assertEqual(messages, [])

            state.update(http_5xx_last_5m=5, gemini_consecutive_failures=3, quest_completion_failures=1)
            monitor.poll_api()
            monitor.poll_database()
            self.assertEqual(len(messages), 5)
            self.assertTrue(all(not m.startswith("[RECOVERED]") for m in messages))
            state["quest_completion_failures"] += 1
            monitor.poll_api()
            monitor.poll_database()
            self.assertEqual(len(messages), 5)

            available.update({"/health": True, "/health/db": True})
            state.update(http_5xx_last_5m=0, gemini_consecutive_failures=0)
            monitor.poll_api()
            monitor.poll_database()
            self.assertEqual(len(messages), 10)
            self.assertTrue(all(m.startswith("[RECOVERED]") for m in messages[5:]))

    def test_alert_retries_delivery_and_limits_repeat_incidents(self):
        messages = []
        alert = Alert("outage", "recovery")

        def unavailable(message):
            raise TelegramError("Temporary failure.")

        with self.assertLogs("lifequest.monitor_worker", level="WARNING"):
            alert.update(True, unavailable, 0)
        alert.update(True, messages.append, 30)
        alert.update(True, messages.append, 60)
        alert.update(False, messages.append, 90)
        alert.update(True, messages.append, 120)
        alert.update(True, messages.append, 330)
        self.assertEqual(messages, ["outage", "recovery", "outage"])

    def test_telegram_transport_sends_minimal_payload_and_redacts_errors(self):
        def respond(request):
            payload = json.loads(request.content)
            if request.url.path.endswith("/getUpdates"):
                return httpx.Response(200, json={"ok": True, "result": [
                    {"channel_post": {"chat": {"id": -100123, "type": "channel"}, "text": "private post"}},
                ]})
            self.assertEqual(payload, {"chat_id": "-100123", "text": "test message"})
            return httpx.Response(401)

        with httpx.Client(transport=httpx.MockTransport(respond)) as client:
            telegram = Telegram(client, "123:SecretFixture", "-100123")
            self.assertEqual(telegram.channel_ids(), {-100123})
            with self.assertRaisesRegex(TelegramError, r"Telegram returned HTTP 401\.") as error:
                telegram.send("test message")
            self.assertNotIn("SecretFixture", str(error.exception))
