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
