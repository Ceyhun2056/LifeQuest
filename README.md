# LifeQuest

LifeQuest turns personal goals into quests and tracks XP, levels, and milestones.
See the [backend guide](backend/README.md) and [frontend guide](frontend/README.md)
for local setup and tests.

## Project layout

- `backend/app/main.py` assembles the FastAPI routes. The `accounts`, `quests`,
  `questlines`, `progress`, `ai`, and `monitoring` packages own their feature
  logic. `database` owns SQLAlchemy models and connections, and Alembic owns migrations.
- `frontend/src/features` contains React screens and feature APIs.
  `frontend/src/shell` assembles routes and the dashboard layout, and
  `frontend/src/shared` contains reusable request and UI code.
  `frontend/src/assets` groups artwork by where it is used.

Start FastAPI with `uvicorn app.main:app --reload`. Run the Telegram worker
separately with `python -m app.monitor_worker`.
