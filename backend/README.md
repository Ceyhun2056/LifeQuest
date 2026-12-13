# LifeQuest API

Use Python 3.12. From the repository root, run:

```sh
cd backend
python -m venv .venv
```

Activate the virtual environment:

- PowerShell: `.\.venv\Scripts\Activate.ps1`
- macOS or Linux: `source .venv/bin/activate`

Then install the dependencies and start the API:

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for interactive API documentation.
`GET http://127.0.0.1:8000/health` should return `{"status":"ok"}`.

## Database

Create a local PostgreSQL database and a login that owns it. Copy
`.env.example` to `.env` and update `DATABASE_URL` with your local credentials.
From `backend/`, apply and check the schema:

```sh
python -m alembic upgrade head
python -m alembic current
```

Generate future migrations with `python -m alembic revision --autogenerate -m "Describe the change"`.
Review the generated migration before applying it. The health endpoint can run without a database.

## Account API

Run `python -m alembic upgrade head` before trying registration or sign-in.
Use JSON with `email` and `password` for `POST /auth/register` and `POST /auth/login`.
Registration accepts passwords from 15 to 128 characters and returns the account's
ID and email. Login returns `access_token`, `token_type`, and `expires_at`. Sessions
expire after eight hours.

Send `Authorization: Bearer <access_token>` to `GET /auth/me` and
`POST /auth/logout`. Logout revokes that token. The database stores salted
Argon2id password hashes and session-token digests.

## Quest API

Use the Bearer token from sign-in for all quest requests.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/quests` | Create a quest and return it with status 201. |
| GET | `/quests` | List your quests, newest first. Use `limit` (1–100, default 50) and `offset` to page through results. |
| GET | `/quests/{quest_id}` | View one of your quests. |
| PATCH | `/quests/{quest_id}` | Edit selected fields on one of your quests. |
| POST | `/quests/{quest_id}/complete` | Mark one of your quests complete and return the quest and XP totals. |
| DELETE | `/quests/{quest_id}` | Delete one of your quests and return status 204. |

Creation requires a nonblank `title` and a `difficulty` of `easy`, `medium`,
or `hard`. Include `description` or a timezone-aware ISO 8601 `due_at` if needed.
With PATCH, omit fields to keep their values. Pass `null` to clear
`description` or `due_at`. An unknown quest ID and a quest owned by another
account both return 404.

## Questline API

Send the same Bearer token used for quests.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/questlines` | Create a questline with a required `title` and an optional `goal`. |
| GET | `/questlines` | List your questlines and their progress counts. Supports the same pagination as quests. |
| GET | `/questlines/{questline_id}` | View a questline and its quests in order. |
| PATCH | `/questlines/{questline_id}` | Edit the title or goal. Pass `null` to clear the goal. |
| PUT | `/questlines/{questline_id}/quests` | Replace the ordered membership with `{"quest_ids":[3,1]}`. An empty list detaches all quests. |
| DELETE | `/questlines/{questline_id}` | Delete the questline and keep its quests as standalone quests. |

To save a reviewed plan, send optional `quest_ids` for existing quests and
`quests` for new quests. New quests use the same fields as `POST /quests` and
are appended after the existing quests, in the supplied order. A quest already
assigned to a different questline returns 409. Missing quests and quests
owned by another account return 404.

## Quest completion and progress

Send the same Bearer token to `POST /quests/{quest_id}/complete`. The request
does not need a body. The response contains `quest` (including `completed_at`)
and `progress` (with `total_xp`, `level`, and `next_level_xp`). Repeat
requests keep the original completion time and add no further XP.

The first completion earns 10 XP for Easy, 25 for Medium, or 50 for Hard.
Editing or deleting a completed quest does not change earned XP. Accounts
start at Level 1. Levels 2, 3, and 4 start at 100, 200, and 300 XP, then
each level requires another 150 XP. `next_level_xp` is the cumulative
threshold for the next level.

Use `GET /progress` to load the signed-in user's progress without completing
a quest. The dashboard can combine this with the quest list's completion
timestamps and the questline list's progress counts.

## Achievements

Run `python -m alembic upgrade head`, then call `GET /achievements` with an
account Bearer token. It returns each badge's `id`, `title`, `description`,
and `earned` status for the signed-in user.

| ID | Badge | Milestone |
| --- | --- | --- |
| `first-quest` | First Quest | Complete one quest. |
| `trailblazer` | Trailblazer | Earn 250 total XP. |
| `questmaster` | Questmaster | Complete 15 quests. |

Each quest counts once. Deleting a completed quest preserves earned XP and
achievement progress. When upgrading an existing database, the count starts
from completed quests still in the database. Previously earned XP still
qualifies for First Quest and Trailblazer.

## AI questline drafts

Set `GROQ_API_KEY` in the backend's local `.env` or server environment and
restart the backend. `GROQ_MODEL` defaults to `openai/gpt-oss-20b`.
The backend sends the submitted goal and planning window to Groq. Other
account data stays in LifeQuest.

Send an authenticated `POST /ai/questline-drafts` request with a `goal` (1–1500
characters) and an optional `target_date` (ISO calendar date, `YYYY-MM-DD`).
The date must be today or later in UTC. When omitted, Groq plans within the
next 14 days. The response contains a suggested `title`, the original `goal`,
and 1–8 editable `quests`, each with a `title`, `description`, `difficulty`, and
`due_date` (calendar date). To save the reviewed draft, send it to
`POST /questlines` with each `due_date` converted to a timezone-aware `due_at`
using the user's local date and preferred time.

Draft generation writes nothing to the database. Provider failures return
a retryable service message. Missing configuration returns 503. Accounts,
quests, and manual questline creation can run without Groq configuration.

[Groq structured outputs](https://console.groq.com/docs/structured-outputs)

## Backend integration tests

From `backend/`, install `requirements.txt` and set
`LIFEQUEST_TEST_DATABASE_URL` to a local PostgreSQL test database, for example
`postgresql+psycopg://lifequest:lifequest@localhost:5432/lifequest_test`.
The test role needs permission to create a schema in that database. The suite
runs migrations in a temporary schema and removes it when finished. It uses
simulated Groq responses and requires no API key.

Run all backend tests with:

```sh
python -m unittest discover -s tests -v
```

## Quest recommendations

Send an authenticated `POST /ai/quest-recommendations` with
`{"questline_id": 1}`. It returns `{"quests": [...]}` with up to three
optional suggestions in the same format as draft quests. Only the chosen
questline's goal (or its title if the goal is blank) and up to 20 completed
and 20 active quest titles from that questline are sent to Groq. Suggestions
with an existing or repeated title are dropped. Requests for someone else's
questline return 404.

Generation does not save anything. To keep a suggestion as a standalone
quest, send it to `POST /quests` after converting `due_date` to a
timezone-aware `due_at`.

## Adventure journal and characters

Run `python -m alembic upgrade head` before using the journal or changing
characters. With a bearer token, use `GET /journal` for completed quests,
total completions, the current streak and XP over the last seven UTC days.
Pass the last entry's ID as `before` to load older entries when `has_more`
is true. A streak stays active through the next day even if the user hasn't
completed a quest that day yet.

New history entries capture the title and XP at completion, so later edits
or deletions preserve the history. The migration imports completed quests
still in the database, estimating their XP from their current difficulty.
Previously deleted quests cannot be reconstructed.

Use `PATCH /auth/me` with `{"avatar":"stargazer"}` to select a character.
The other choices are `trailkeeper`, `rune-scholar` and `grove-scout`.
`GET /auth/me` includes the saved avatar.

## Telegram monitoring (FR-14)

From `backend/`, put your BotFather token in `TELEGRAM_BOT_TOKEN` in the local
`.env`. Create a separate random token for `MONITOR_METRICS_TOKEN`. The API
and worker must read the same monitoring token. Use placeholders in Git.

Give the bot **Post Messages** administrator permission in the team channel.
For a private channel, post a short message there after adding the bot, then run
the first command below to find the numeric ID. Put that ID in
`TELEGRAM_CHAT_ID`. A public channel can use its `@username`.

```powershell
.\.venv\Scripts\python.exe -m app.monitor_worker --find-channel
.\.venv\Scripts\python.exe -m app.monitor_worker --test-alert
.\.venv\Scripts\python.exe -m app.monitor_worker
```

Run FastAPI and the worker in separate terminals. Set `MONITOR_API_URL` if
the API uses a different port. Keep the worker running while restarting the
API so it can report an outage and recovery. Run one API process and one
monitoring worker per deployment. The counters and alert state are in memory.

| Check | Alert condition |
| --- | --- |
| `/health`, every 30 s | Three consecutive failed checks |
| `/health/db`, every 60 s | Two consecutive failed PostgreSQL checks |
| `/metrics`, every 30 s | Five HTTP 5xx responses within five minutes |
| `/metrics`, every 30 s | Three consecutive failed Groq requests |
| `/metrics`, every 30 s | An increase in failed quest-completion transactions |

`/metrics` requires `Authorization: Bearer <MONITOR_METRICS_TOKEN>`. The
API logs JSON events with technical status information. The worker posts one
alert per active incident, rate-limits repeats of the same rule to five minutes,
and posts a recovery when the condition clears. Alerts contain no account,
goal, or quest text. To verify the outage flow, stop FastAPI locally, wait
for the alert, then restart it while leaving the worker running.

### Optional Telegram commands

1. Stop the command listener if one is already running. Each team member
   should open a private chat with the bot and send `/start`.
2. Run `python -m app.monitor_worker --find-users` from `backend/` (use the
   virtual environment's Python). Match each printed ID to the teammate who
   sent the message before adding it to the allowlist.
3. Put the approved IDs in the local `.env`, for example
   `TELEGRAM_ADMIN_IDS=123456789,987654321`. Restart FastAPI to pick up the
   metrics counter, and start the monitoring worker as usual.
4. Send `/start` again to register the private menu. Use `/status` to check
   FastAPI, PostgreSQL and Groq. Use `/testalert` to send a test notification
   to the configured channel. The command has a one-minute cooldown.

Only allowlisted users can use the commands, and their replies go to their
private bot chats. A zero Groq request count means the API has observed no
Groq requests since it started. Commands are optional and use a separate
listener from the alert scheduler. Use a single command listener per bot.
For a second worker during the outage demo, pass `--alerts-only`.
