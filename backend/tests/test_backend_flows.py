import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta, timezone
from threading import Barrier
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.schema import CreateSchema, DropSchema

from app.main import app


class BackendFlowTests(TestCase):
    @classmethod
    def setUpClass(cls):
        url = os.environ.get("LIFEQUEST_TEST_DATABASE_URL")
        if not url:
            raise RuntimeError("Set LIFEQUEST_TEST_DATABASE_URL to a local PostgreSQL test database.")

        schema = f"lifequest_test_{uuid4().hex}"
        admin_engine = create_engine(url)
        cls.addClassCleanup(admin_engine.dispose)

        def drop_schema():
            with admin_engine.begin() as connection:
                connection.execute(DropSchema(schema, cascade=True))

        with admin_engine.begin() as connection:
            connection.execute(CreateSchema(schema))
        cls.addClassCleanup(drop_schema)

        engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
        cls.addClassCleanup(engine.dispose)
        cls.enterClassContext(patch("app.database.session.get_engine", return_value=engine))
        command.upgrade(Config("alembic.ini"), "head")

    def setUp(self):
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def result(self, response, expected_status):
        self.assertEqual(response.status_code, expected_status, response.text)
        return response.json()

    def account(self):
        credentials = {
            "email": f"{uuid4().hex}@example.com",
            "password": "local test fixture password",
        }
        account = self.result(self.client.post("/auth/register", json=credentials), 201)
        self.assertNotIn("password", account)
        self.assertNotIn("password_hash", account)
        login = self.result(self.client.post("/auth/login", json=credentials), 200)
        return account, {"Authorization": f"Bearer {login['access_token']}"}

    def quest(self, headers, title, difficulty="easy"):
        return self.result(self.client.post(
            "/quests", headers=headers, json={"title": title, "difficulty": difficulty},
        ), 201)

    def test_recurring_quest_schedules_one_new_occurrence_per_completion(self):
        _, headers = self.account()
        data = {"title": "Review notes", "difficulty": "easy", "repeat": "daily"}
        self.assertEqual(self.client.post("/quests", headers=headers, json=data).status_code, 422)

        overdue = datetime.now(timezone.utc) - timedelta(days=3, hours=1)
        data["due_at"] = overdue.isoformat()
        first = self.result(self.client.post("/quests", headers=headers, json=data), 201)
        member = {"title": "Study", "quest_ids": [first["id"]]}
        self.assertEqual(self.client.post("/questlines", headers=headers, json=member).status_code, 409)
        path = f"/quests/{first['id']}/complete"
        for _ in range(2):
            result = self.result(self.client.post(path, headers=headers), 200)
            self.assertEqual(result["progress"]["total_xp"], 10)

        second, completed = self.result(self.client.get("/quests", headers=headers), 200)
        self.assertEqual(completed["id"], first["id"])
        self.assertEqual(second["repeat"], "daily")
        self.assertEqual(datetime.fromisoformat(second["due_at"]), overdue + timedelta(days=4))
        self.assertIsNone(second["completed_at"])

    def test_questline_milestone_reward_and_weekly_recap(self):
        _, headers = self.account()
        _, other = self.account()
        preferences = {"theme": "moonlit", "motion": "reduced", "cosmetic": "frame"}
        self.assertEqual(self.client.put("/preferences", headers=headers, json=preferences).status_code, 403)
        templates = self.result(self.client.get("/questline-templates", headers=headers), 200)
        study = templates[0]
        tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
        study["quests"][0]["due_at"] = tomorrow.isoformat()
        line = self.result(self.client.post("/questlines", headers=headers, json={
            field: study[field] for field in ("title", "goal", "quests")
        }), 201)
        line_path = f"/questlines/{line['id']}"
        self.assertTrue(line["quests"][1]["milestone"])
        reordered = self.result(self.client.put(line_path + "/quests", headers=headers, json={
            "quest_ids": [step["id"] for step in reversed(line["quests"])]
        }), 200)
        self.assertTrue(reordered["quests"][1]["milestone"])
        planner = self.result(self.client.get("/planner?time_zone=Asia/Baku", headers=headers), 200)
        self.assertEqual([quest["id"] for quest in planner["quests"]], [line["quests"][0]["id"]])
        self.assertEqual(self.result(self.client.get("/planner", headers=other), 200)["quests"], [])

        for step in reordered["quests"]:
            self.result(self.client.post(f"/quests/{step['id']}/complete", headers=headers), 200)

        self.assertEqual(self.client.delete(line_path, headers=headers).status_code, 204)
        self.assertEqual(self.result(self.client.put("/preferences", headers=headers, json=preferences), 200), preferences)
        self.assertEqual(self.result(self.client.get("/preferences", headers=headers), 200), preferences)
        planner = self.result(self.client.get("/planner", headers=headers), 200)
        self.assertEqual(planner["recap"], {
            "quests_completed": 3, "xp_earned": 85, "questlines_advanced": 1, "questlines_finished": 1,
        })
        badges = {badge["id"]: badge for badge in self.result(self.client.get("/achievements", headers=headers), 200)}
        self.assertTrue(badges["trails-end"]["earned"])
        self.assertEqual((badges["hard-road"]["current"], badges["hard-road"]["target"]), (1, 5))
        self.assertEqual(self.client.get("/planner?time_zone=invalid", headers=headers).status_code, 422)

    def test_session_requires_login_and_is_revoked_at_logout(self):
        account, headers = self.account()
        self.assertEqual(self.client.get("/auth/me").status_code, 401)
        self.assertEqual(self.result(self.client.get("/auth/me", headers=headers), 200), account)
        self.assertEqual(self.client.post("/auth/logout", headers=headers).status_code, 204)
        self.assertEqual(self.client.get("/auth/me", headers=headers).status_code, 401)
        self.assertEqual(self.client.get("/quests", headers=headers).status_code, 401)

    def test_quest_crud_and_owner_isolation(self):
        _, owner = self.account()
        _, other = self.account()
        quest = self.quest(owner, "Read the textbook")
        path = f"/quests/{quest['id']}"

        self.assertEqual(self.result(self.client.get("/quests", headers=other), 200), [])
        self.assertEqual(self.client.get(path, headers=other).status_code, 404)
        self.assertEqual(self.client.patch(path, headers=other, json={"title": "Other title"}).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=other).status_code, 404)
        edited = self.result(self.client.patch(path, headers=owner, json={"title": "Read chapter 3"}), 200)
        self.assertEqual(edited["title"], "Read chapter 3")
        self.assertEqual(self.client.delete(path, headers=owner).status_code, 204)
        self.assertEqual(self.client.get(path, headers=owner).status_code, 404)

    def test_questline_membership_is_ordered_and_detached_on_delete(self):
        _, owner = self.account()
        _, other = self.account()
        first = self.quest(owner, "Read notes")["id"]
        second = self.quest(owner, "Practice")["id"]
        line = self.result(self.client.post(
            "/questlines", headers=owner, json={"title": "Study plan", "quest_ids": [first, second]},
        ), 201)
        path = f"/questlines/{line['id']}"
        self.assertEqual(self.client.get(path, headers=other).status_code, 404)
        swapped = self.result(self.client.put(
            f"{path}/quests", headers=owner, json={"quest_ids": [second, first]},
        ), 200)
        self.assertEqual([quest["id"] for quest in swapped["quests"]], [second, first])
        self.assertEqual(self.client.delete(path, headers=owner).status_code, 204)
        for quest_id in (first, second):
            quest = self.result(self.client.get(f"/quests/{quest_id}", headers=owner), 200)
            self.assertIsNone(quest["questline_id"])
            self.assertIsNone(quest["position"])

    def test_completion_awards_xp_once_and_updates_questline(self):
        _, owner = self.account()
        _, other = self.account()
        quest = self.quest(owner, "Finish practice", "hard")
        quest_id = quest["id"]
        line = self.result(self.client.post(
            "/questlines", headers=owner, json={"title": "Exam review", "quest_ids": [quest_id]},
        ), 201)
        path = f"/quests/{quest_id}/complete"
        self.assertEqual(self.client.post(path, headers=other).status_code, 404)
        barrier = Barrier(2)

        def complete():
            barrier.wait(timeout=5)
            return self.client.post(path, headers=owner)

        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(complete)
            second = pool.submit(complete)
            results = [self.result(response.result(timeout=10), 200) for response in (first, second)]

        awarded, repeated = sorted(results, key=lambda result: result["xp_awarded"], reverse=True)
        self.assertEqual(awarded["quest"], repeated["quest"])
        self.assertEqual(awarded["progress"], repeated["progress"])
        self.assertEqual(awarded["xp_awarded"], 50)
        self.assertEqual(repeated["xp_awarded"], 0)
        self.assertEqual({badge["id"] for badge in awarded["unlocked_achievements"]}, {"first-quest", "trails-end"})
        self.assertEqual(repeated["unlocked_achievements"], [])
        self.assertIsNotNone(awarded["quest"]["completed_at"])
        self.assertEqual(results[0]["progress"]["total_xp"], 50)
        next_quest = self.quest(owner, "Complete mock exam", "hard")["id"]
        leveled = self.result(self.client.post(f"/quests/{next_quest}/complete", headers=owner), 200)
        expected = {"total_xp": 100, "level": 2, "next_level_xp": 200}
        self.assertEqual(leveled["progress"], expected)
        self.assertEqual(self.result(self.client.get("/progress", headers=owner), 200), expected)
        line = self.result(self.client.get(f"/questlines/{line['id']}", headers=owner), 200)
        self.assertEqual(line["completed_quests"], 1)

    def test_achievement_milestones_are_private_and_survive_quest_deletion(self):
        _, owner = self.account()
        _, other = self.account()
        self.assertEqual(self.client.get("/achievements").status_code, 401)

        def earned(headers):
            badges = self.result(self.client.get("/achievements", headers=headers), 200)
            return {badge["id"] for badge in badges if badge["earned"]}

        self.assertEqual(earned(owner), set())

        first = self.quest(owner, "First milestone", "hard")["id"]
        path = f"/quests/{first}/complete"
        self.result(self.client.post(path, headers=owner), 200)
        self.result(self.client.post(path, headers=owner), 200)
        self.assertEqual(earned(owner), {"first-quest"})
        self.assertEqual(self.client.delete(f"/quests/{first}", headers=owner).status_code, 204)

        for index in range(2, 16):
            difficulty = "hard" if index <= 5 else "easy"
            quest_id = self.quest(owner, f"Milestone quest {index}", difficulty)["id"]
            self.result(self.client.post(f"/quests/{quest_id}/complete", headers=owner), 200)
            if index in (4, 5, 14):
                expected = {"first-quest"} if index == 4 else {"first-quest", "trailblazer", "hard-road"}
                self.assertEqual(earned(owner), expected)

        all_badges = {"first-quest", "trailblazer", "questmaster", "hard-road"}
        self.assertEqual(earned(owner), all_badges)
        self.assertEqual(self.client.delete(f"/quests/{quest_id}", headers=owner).status_code, 204)
        self.assertEqual(earned(owner), all_badges)
        self.assertEqual(earned(other), set())

    def test_generated_draft_is_only_persisted_when_saved(self):
        _, headers = self.account()
        due = datetime.now(timezone.utc).date() + timedelta(days=2)
        draft = {"title": "Statistics practice", "quests": [{
            "title": "Review distributions",
            "description": "Summarize the notes.",
            "difficulty": "easy",
            "due_date": due.isoformat(),
        }]}
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-placeholder", "GROQ_MODEL": "openai/gpt-oss-20b"}):
            with patch("app.ai.groq.httpx.post", return_value=self.groq_reply(draft)) as provider:
                result = self.result(self.client.post(
                    "/ai/questline-drafts", headers=headers, json={"goal": "Prepare for the exam"},
                ), 200)
        request = provider.call_args
        self.assertEqual(request.args[0], "https://api.groq.com/openai/v1/chat/completions")
        self.assertEqual(request.kwargs["headers"], {"Authorization": "Bearer test-placeholder"})
        payload = request.kwargs["json"]
        self.assertEqual(payload["model"], "openai/gpt-oss-20b")
        self.assertEqual([message["role"] for message in payload["messages"]], ["system", "user"])
        self.assertEqual(payload["response_format"]["type"], "json_schema")
        structured_output = payload["response_format"]["json_schema"]
        self.assertIs(structured_output["strict"], True)
        self.assertIs(structured_output["schema"]["additionalProperties"], False)
        self.assertIs(structured_output["schema"]["properties"]["quests"]["items"]["additionalProperties"], False)
        self.assertEqual(result["quests"], draft["quests"])
        self.assertEqual(self.result(self.client.get("/questlines", headers=headers), 200), [])
        self.assertEqual(self.result(self.client.get("/quests", headers=headers), 200), [])

        step = result["quests"][0]
        step.pop("due_date")
        step["due_at"] = datetime.combine(due, time(17), timezone.utc).isoformat()
        step["title"] = "Review normal distributions"
        saved = self.result(self.client.post("/questlines", headers=headers, json=result), 201)
        self.assertEqual(saved["quests"][0]["title"], step["title"])
        self.assertEqual(saved["completed_quests"], 0)

    def test_draft_rejects_bad_input_and_handles_provider_failures(self):
        _, headers = self.account()
        path = "/ai/questline-drafts"
        body = {"goal": "Prepare for the exam"}
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-placeholder", "GROQ_MODEL": "openai/gpt-oss-20b"}):
            with patch("app.ai.groq.httpx.post") as provider:
                self.assertEqual(self.client.post(path, json=body).status_code, 401)
                self.assertEqual(self.client.post(path, headers=headers, json={
                    **body, "target_date": "2000-01-01",
                }).status_code, 422)
                provider.assert_not_called()

                provider.return_value = self.groq_reply({"title": "Invalid", "quests": []})
                self.assertEqual(self.client.post(path, headers=headers, json=body).status_code, 502)
                provider.return_value = self.groq_reply({}, finish_reason="length")
                self.assertEqual(self.client.post(path, headers=headers, json=body).status_code, 502)
                provider.side_effect = httpx.ReadTimeout("test provider timeout")
                self.assertEqual(self.client.post(path, headers=headers, json=body).status_code, 504)
        self.assertEqual(self.result(self.client.get("/questlines", headers=headers), 200), [])

    def test_recommendations_use_owned_questline_and_do_not_save_suggestions(self):
        _, owner = self.account()
        _, other = self.account()
        completed = self.quest(owner, "Read chapter three")["id"]
        active = self.quest(owner, "Solve practice problems")["id"]
        self.quest(owner, "Unrelated private quest")
        self.quest(other, "Other account private quest")
        self.result(self.client.post(f"/quests/{completed}/complete", headers=owner), 200)
        line = self.result(self.client.post("/questlines", headers=owner, json={
            "title": "Statistics", "goal": "Prepare for the final", "quest_ids": [completed, active],
        }), 201)
        path = "/ai/quest-recommendations"
        request = {"questline_id": line["id"]}
        tomorrow = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
        suggestion = {
            "title": "Take a timed mock exam",
            "description": "Review the questions you missed after answering.",
            "difficulty": "medium",
            "due_date": tomorrow,
        }
        before = self.result(self.client.get("/quests", headers=owner), 200)
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-placeholder", "GROQ_MODEL": "openai/gpt-oss-20b"}):
            with patch("app.ai.groq.httpx.post") as provider:
                self.assertEqual(self.client.post(path, json=request).status_code, 401)
                self.assertEqual(self.client.post(path, headers=other, json=request).status_code, 404)
                provider.assert_not_called()
                provider.return_value = self.groq_reply({"quests": [
                    {**suggestion, "title": "SOLVE   practice problems"}, suggestion,
                    {**suggestion, "title": "Take a Timed Mock Exam"},
                ]})
                result = self.result(self.client.post(path, headers=owner, json=request), 200)
                self.assertEqual(result, {"quests": [suggestion]})
                payload = provider.call_args.kwargs["json"]
                context = json.loads(payload["messages"][1]["content"])
                self.assertEqual(context["goal"], "Prepare for the final")
                self.assertEqual(context["completed_quests"], ["Read chapter three"])
                self.assertEqual(context["active_quests"], ["Solve practice problems"])
                provider.return_value = self.groq_reply({"quests": [{**suggestion, "due_date": "2000-01-01"}]})
                self.assertEqual(self.client.post(path, headers=owner, json=request).status_code, 502)
                provider.return_value = self.groq_reply({"quests": []})
                self.assertEqual(self.result(self.client.post(path, headers=owner, json=request), 200), {"quests": []})

        self.assertEqual(self.result(self.client.get("/quests", headers=owner), 200), before)

    @staticmethod
    def groq_reply(draft, finish_reason="stop"):
        return httpx.Response(
            200,
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
            json={"choices": [{"finish_reason": finish_reason, "message": {"content": json.dumps(draft)}}]},
        )

    def test_journal_keeps_awarded_xp_and_avatar_is_private(self):
        _, owner = self.account()
        _, other = self.account()
        self.assertEqual(self.client.get("/journal").status_code, 401)
        self.assertEqual(self.client.patch("/auth/me", json={"avatar": "stargazer"}).status_code, 401)
        self.assertEqual(self.client.patch("/auth/me", headers=owner, json={"avatar": "unknown"}).status_code, 422)
        self.result(self.client.patch("/auth/me", headers=owner, json={"avatar": "stargazer"}), 200)
        self.assertEqual(self.result(self.client.get("/auth/me", headers=owner), 200)["avatar"], "stargazer")
        self.assertEqual(self.result(self.client.get("/auth/me", headers=other), 200)["avatar"], "trailkeeper")

        quest = self.quest(owner, "Finish the report", "hard")
        path = f"/quests/{quest['id']}"
        self.result(self.client.post(f"{path}/complete", headers=owner), 200)
        self.result(self.client.post(f"{path}/complete", headers=owner), 200)
        self.result(self.client.patch(path, headers=owner, json={"difficulty": "easy"}), 200)
        self.assertEqual(self.client.delete(path, headers=owner).status_code, 204)

        journal = self.result(self.client.get("/journal", headers=owner), 200)
        self.assertEqual(journal["completed_count"], 1)
        self.assertEqual(journal["current_streak"], 1)
        self.assertEqual(len(journal["week"]), 7)
        self.assertEqual(sum(day["xp"] for day in journal["week"]), 50)
        self.assertEqual([(entry["title"], entry["xp"]) for entry in journal["entries"]], [
            ("Finish the report", 50),
        ])
        self.assertEqual(self.result(self.client.get("/journal", headers=other), 200)["entries"], [])

    def test_failed_quest_completion_rolls_back_and_counts_transaction(self):
        from sqlalchemy.exc import SQLAlchemyError

        from app.monitoring.metrics import metrics

        _, owner = self.account()
        quest = self.quest(owner, "Finish practice", "medium")
        path = f"/quests/{quest['id']}"
        before = metrics.snapshot().quest_completion_failures
        with patch("sqlalchemy.orm.Session.commit", side_effect=SQLAlchemyError("write failure")):
            self.assertEqual(self.client.post(f"{path}/complete", headers=owner).status_code, 500)
        self.assertEqual(metrics.snapshot().quest_completion_failures, before + 1)
        self.assertIsNone(self.result(self.client.get(path, headers=owner), 200)["completed_at"])
        self.assertEqual(self.result(self.client.get("/progress", headers=owner), 200)["total_xp"], 0)
        self.result(self.client.post(f"{path}/complete", headers=owner), 200)
