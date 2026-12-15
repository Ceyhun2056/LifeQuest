# LifeQuest

LifeQuest is a productivity web app for students and anyone who wants to break
a goal into manageable tasks. Users create quests, organize them into questlines,
and earn XP as they finish them. They can track progress in the Adventure
Journal, choose a pixel-art character, and use Groq to draft a questline or
suggest what to do next.

**CSCI 3509 Intro to Software Engineering, Group 7**

Jeyhun Naghiyev and Mahammad Mammadli · Instructor Kamila Ismayilova

## Run locally

Use Python 3.12, Node.js 20.19+ on the 20.x line or Node.js 22.12+, and a running
PostgreSQL server. The commands below use Windows PowerShell.

### 1. Prepare PostgreSQL

Create a database named `lifequest` and a login named `lifequest` that owns
it. In pgAdmin or SQL Shell, connect as a PostgreSQL administrator and run
these statements if the role and database do not already exist:

```sql
CREATE ROLE lifequest WITH LOGIN;
CREATE DATABASE lifequest OWNER lifequest;
```

Set a password for that login in pgAdmin or run `\password lifequest` in SQL
Shell. Use the credentials for your own PostgreSQL installation in the next step.

### 2. Start the backend

From the repository root:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `DATABASE_URL` in `backend/.env` to match your PostgreSQL host, port,
login, and database. Its format is
`postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE`. Keep credentials and
tokens in the local environment or your hosting provider's secret settings.

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Open [Swagger UI](http://127.0.0.1:8000/docs) for the API contract.
[API health](http://127.0.0.1:8000/health) checks the FastAPI process.
[Database health](http://127.0.0.1:8000/health/db) checks PostgreSQL with
`SELECT 1`.

### 3. Start the frontend

In a second terminal, from the repository root:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite, usually [http://localhost:5173](http://localhost:5173).
Register a test account with a password of at least 15 characters, then sign in.
On macOS or Linux, use `python3.12` to create the virtual environment,
`./.venv/bin/python` to run backend commands, and `npm` for frontend commands.

### 4. Enable live Groq and Telegram monitoring

Create an [API key in the Groq console](https://console.groq.com/keys),
add it as `GROQ_API_KEY` in `backend/.env`, and restart the API.
The optional `GROQ_MODEL` setting defaults to `openai/gpt-oss-20b`.
Choose a model that supports strict JSON schemas when overriding the default. To enable live **Generate draft** in the frontend,
set this in the frontend terminal before starting or restarting Vite:

```powershell
$env:LIFEQUEST_LIVE_DRAFTS = "true"
npm.cmd run dev
```

The draft editor offers a labeled sample when live drafts are disabled.
Open a saved questline to try **Get suggestions** with a configured Groq key.

For Telegram, add your bot as a channel administrator with permission to post.
Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `backend/.env`. For a
private channel, post a message after adding the bot and use `--find-channel`
to find its numeric ID. A public channel can use its `@username`. Set a
separate random `MONITOR_METRICS_TOKEN` in the same environment for the API
and worker. Set `MONITOR_API_URL` if the API uses a different port.

From a third terminal in `backend/`, run the applicable commands:

```powershell
.\.venv\Scripts\python.exe -m app.monitor_worker --find-channel
.\.venv\Scripts\python.exe -m app.monitor_worker --test-alert
.\.venv\Scripts\python.exe -m app.monitor_worker
```

## User interface

| Screen | What users can do |
| --- | --- |
| Sign in and register | Create an account and sign in. The app keeps the session token in memory and requires sign-in again after a refresh. |
| Dashboard | Complete quests, view character progress, and see a postcard upon leveling up. |
| Quests | Create, edit, view, and delete tasks. Set a deadline and daily or weekly recurrence for standalone quests. |
| Questlines | Group tasks, start from an editable template, mark milestones, and see progress in map or list view. The trail map supports up to five steps. |
| AI draft editor | Preview, edit, and save a draft. Review optional next-quest suggestions in a saved questline. |
| Achievements | Track badge progress and equip earned cosmetic rewards. |
| Weekly planner | Browse deadlines for seven days, move tasks to tomorrow, and recap recent completions and XP. |
| Settings | Choose Classic, Golden Hour, or Moonlit Trail and set motion preferences. |
| Adventure Journal | Browse completed quests and see the completion count, daily streak, and XP over the last seven UTC days. |
| Character selection | Preview and save one of four avatars to the account. |

The dashboard celebrates confirmed completions with an XP fill and shows
newly earned achievement notices. The trail map reveals completed segments
and moves the flag to the next step. Live AI generation shows a quill until
the editable draft is ready. These effects respect both system motion
preferences and the account's Reduce animations setting.

The responsive UI uses the Willow Trail artwork, pixel-art sprites, and a
lavender, sage, and gold palette. See the
[dashboard design in Figma](https://www.figma.com/design/FgaIHwA3W78LLtwBGSg9lW?node-id=5-233)
and [enhancement designs](https://www.figma.com/design/FgaIHwA3W78LLtwBGSg9lW?node-id=74-232).

![Willow Trail dashboard artwork with Trailkeeper and their companion](frontend/src/assets/scenes/willow-trail-daylight.webp)

## Tech stack and architecture

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router, Tailwind CSS, custom React components |
| API and validation | Python, FastAPI, Uvicorn, Pydantic |
| Data | PostgreSQL, SQLAlchemy, psycopg, Alembic |
| Authentication | Argon2id password hashing and bearer sessions |
| Integrations | Groq API, Telegram Bot API, HTTPX |
| Design, collaboration, and tests | Figma, GitHub, Python unittest, Playwright |

```mermaid
flowchart LR
    UI["React frontend"] -->|JSON over HTTP| API["FastAPI backend"]
    API -->|SQLAlchemy and psycopg| DB[("PostgreSQL")]
    API -->|Drafts and suggestions| AI["Groq API"]
```

Vite forwards `/auth` unchanged and removes the `/api` prefix from feature
requests before they reach FastAPI. For deployment, configure equivalent
reverse-proxy routes. The Telegram worker runs in a separate process so it
can report that the API has stopped responding.

The backend entry point, [app/main.py](backend/app/main.py), registers routes
from accounts, quests, questlines, progress, AI, and monitoring packages.
Quest and questline services own their transaction and ordering rules.
The database package owns the models and sessions. In the frontend,
[`src/features`](frontend/src/features) owns feature views and APIs,
[`src/shell`](frontend/src/shell) owns routing and layout, and
[`src/shared`](frontend/src/shared) contains the reusable HTTP client,
request hook, and shared UI components.

## PostgreSQL design

```mermaid
erDiagram
    USERS ||--o{ ACCOUNT_SESSIONS : owns
    USERS ||--o{ QUESTLINES : owns
    USERS ||--o{ QUESTS : owns
    USERS ||--o| USER_PROGRESS : tracks
    USERS ||--o{ QUEST_COMPLETIONS : records
    USERS ||--o{ EARNED_ACHIEVEMENTS : unlocks
    QUESTLINES o|--o{ QUESTS : groups
    USERS {
        int id PK
        string email UK
        string password_hash
        string avatar
        string theme
        string motion
        string cosmetic
    }
    ACCOUNT_SESSIONS {
        string token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    QUESTLINES {
        int id PK
        int user_id FK
        string title
        string goal
    }
    QUESTS {
        int id PK
        int user_id FK
        int questline_id FK
        int position
        string title
        string description
        string difficulty
        string repeat
        bool milestone
        timestamptz due_at
        timestamptz completed_at
    }
    USER_PROGRESS {
        int user_id PK, FK
        int total_xp
        int level
        int completed_quests
    }
    QUEST_COMPLETIONS {
        int id PK
        int user_id FK
        string title
        timestamptz completed_at
        int xp
        int questline_id
        bool finished_questline
    }
    EARNED_ACHIEVEMENTS {
        int user_id PK, FK
        string achievement_id PK
    }
```

- **Ownership.** The composite foreign key on `quests(questline_id, user_id)`
  requires a quest and its questline to belong to the same account. Each
  position in a questline is unique. A standalone quest has no position.
- **Completion.** Completing an Easy, Medium, or Hard quest earns 10, 25,
  or 50 XP. The quest row lock serializes repeat completions. PostgreSQL
  commits the quest status, account progress, and journal record together.
- **History.** Completed quest snapshots retain the title and XP even if the
  quest is later edited or deleted. Achievements are calculated from account
  progress and completion history. A permanent award records the first
  completed questline so deleting the questline preserves the reward.
- **Migrations.** Alembic manages the schema and records its revision in
  `alembic_version`. Revision `0004` adds avatar selection and journal records.
  Revision `0005` adds preferences, recurrence, milestones, and questline
  completion snapshots. Existing questline completions can earn Trail’s End
  during migration. Weekly questline counts use snapshots captured from this
  revision onward.

The recurrence rule keeps one upcoming standalone occurrence at a time.
Completion schedules the next daily or weekly deadline on the original UTC
cadence, skipping elapsed deadlines. Each occurrence awards XP separately.
The planner reads the upcoming seven days in the supplied time zone and
recaps activity from today and the previous six calendar days.

Connect to the configured database using pgAdmin or `psql` to inspect it.
Inside `psql`, run `\dt` to list tables and `\d quests` to see quest columns
and constraints. To check XP after completing a quest:

```sql
SELECT user_id, total_xp, level, completed_quests
FROM user_progress
ORDER BY user_id;

SELECT title, xp, completed_at
FROM quest_completions
ORDER BY completed_at DESC
LIMIT 10;
```

## Backend class diagrams

The first diagram shows how the backend validates quest requests and returns a
completion with updated progress. [Quest schemas](backend/app/quests/schemas.py)
and [progress service](backend/app/progress/service.py) define these classes.

```mermaid
classDiagram
    class QuestCreate {
        +str title
        +str difficulty
        +str description
        +datetime due_at
    }
    class QuestUpdate {
        +str title
        +str difficulty
    }
    class QuestResponse {
        +int id
        +int questline_id
        +int position
        +datetime completed_at
    }
    class ProgressResponse {
        +int total_xp
        +int level
        +int next_level_xp
    }
    class QuestCompletion {
        +QuestResponse quest
        +ProgressResponse progress
    }
    QuestCreate <|-- QuestUpdate
    QuestCompletion *-- QuestResponse
    QuestCompletion *-- ProgressResponse
```

The second diagram shows how the [worker](backend/app/monitoring/worker.py)
evaluates alerts and delegates message delivery to the
[Telegram transport](backend/app/monitoring/telegram.py).

```mermaid
classDiagram
    class Monitor {
        +poll_api()
        +poll_database()
        +run()
    }
    class Alert {
        +str message
        +str recovery
        +bool notified
        +update(failing, send, now)
    }
    class MetricsSnapshot {
        +str instance_id
        +int http_5xx_last_5m
        +int gemini_consecutive_failures
        +int quest_completion_failures
    }
    class Telegram {
        +send(message)
        +channel_ids()
    }
    Monitor *-- Alert
    Monitor --> MetricsSnapshot : reads
    Monitor ..> Telegram : calls injected sender
```

## Sequence diagrams

### Sign in and load the account

```mermaid
sequenceDiagram
    actor U as User
    participant W as React app
    participant A as FastAPI
    participant D as PostgreSQL
    U->>W: Enter email and password
    W->>A: POST /auth/login
    A->>D: Read account
    A->>A: Verify Argon2id hash
    alt Valid credentials
        A->>D: Store token digest and expiration
        A-->>W: Return bearer token and expiration
        W->>A: GET /auth/me with bearer token
        A->>D: Validate session and load account
        A-->>W: Return profile and avatar
    else Invalid credentials
        A-->>W: Return HTTP 401
    end
```

### Complete a quest and award XP

```mermaid
sequenceDiagram
    actor U as User
    participant W as React app
    participant A as FastAPI
    participant D as PostgreSQL
    U->>W: Mark a quest complete
    W->>A: POST /quests/{quest_id}/complete with bearer token
    A->>D: Validate session and lock owned quest
    alt First completion
        A->>D: Set completion time, update XP, and insert journal record
        A->>D: Commit one transaction
    else Quest already completed
        A->>D: Read existing progress
    end
    A-->>W: Return quest and progress
    W-->>U: Show completed quest and updated XP
```

### Generate, review, and save a Groq draft

```mermaid
sequenceDiagram
    actor U as User
    participant W as React app
    participant A as FastAPI
    participant G as Groq
    participant D as PostgreSQL
    U->>W: Enter a goal and optional target date
    W->>A: POST /ai/questline-drafts
    A->>G: Request time-bounded steps
    G-->>A: Return a structured draft
    A-->>W: Return validated draft
    U->>W: Review, edit, and save
    W->>A: POST /questlines
    A->>D: Save the questline and its quests
    A-->>W: Return the saved questline
```

## Technical diagram for monitoring

```mermaid
flowchart LR
    W["Python monitoring worker"] -->|Health and bearer-protected metrics| A["FastAPI"]
    A -->|SELECT 1 for database health| D[("PostgreSQL")]
    W -->|Alert or recovery| T["Telegram Bot API"]
    T --> C["Team alerts channel"]
```

| Signal | When the worker sends an alert |
| --- | --- |
| API health, checked every 30 seconds | Three consecutive failed checks |
| Database health, checked every 60 seconds | Two consecutive failed checks |
| API errors | Five or more HTTP 5xx responses in five minutes |
| Groq requests | Three consecutive failures |
| Quest completion | The failed transaction counter increases |

The `/metrics` response keeps the original `gemini_consecutive_failures` field
for existing Telegram workers. The value tracks Groq requests on this branch.

The worker polls `/metrics` every 30 seconds for the last three signals.
It rate-limits repeat alerts and posts a recovery when the condition clears.
The API stores counters in memory, so the monitoring setup uses one API
process and one worker. Structured logs and Telegram messages use technical
status information without including private goal or quest text.

Optional [private Telegram commands](backend/README.md#optional-telegram-commands)
let team members use `/start`, `/help`, `/status` and `/testalert`. The
allowlist is configured in `backend/.env`.

## Verify the project

- **Backend tests.** In `backend/`, set `LIFEQUEST_TEST_DATABASE_URL` to a
  disposable PostgreSQL database. Run
  `python -m unittest discover -s tests -v` from the virtual environment.
- **Browser tests.** Start FastAPI against the test database. From `frontend/`,
  run `npx playwright install chromium` and `npm run test:e2e`. Run
  `npm run build` to type-check and build the frontend.
- **Manual checks.** Create a questline, complete a Medium quest, and confirm
  that the dashboard adds 25 XP and the Adventure Journal shows the completion.
  Check a live Groq draft separately from the sample. Use `--test-alert`
  to verify delivery to your channel, then stop and restart FastAPI with the
  worker running to check an outage alert and recovery.

See the [backend guide](backend/README.md) for endpoints and environment
details, and the [frontend guide](frontend/README.md) for routes and tests.

## Team contributions

| Team member | Contributions |
| --- | --- |
| Jeyhun Naghiyev | Led backend architecture, PostgreSQL and migrations, authentication and quest APIs, the AI integration, Telegram monitoring, and backend testing. |
| Mahammad Mammadli | Led frontend development and UI/UX, including the dashboard, quest and questline views, the journal, character selection, and browser testing. |
