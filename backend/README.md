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
