# LifeQuest frontend

LifeQuest's React, TypeScript, Vite, and Tailwind starter includes a responsive dashboard, shared navigation, and locally bundled pixel artwork and fonts.

## Run locally

Use Node.js 20.19+ on the 20.x line, or Node.js 22.12+.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To check types and build the production bundle:

```sh
npm run build
```


The dashboard and feature routes require sign-in. The frontend keeps the bearer token in memory, so refreshing or closing the tab requires signing in again. Use **Sign out** to revoke the session on the server.

Design reference: [LifeQuest dashboard in Figma](https://www.figma.com/design/FgaIHwA3W78LLtwBGSg9lW?node-id=5-233).

## Quest board

The quest board uses the FastAPI quest endpoints for listing, viewing, creating,
editing, and deleting quests. For deployed frontends, forward same-origin
`/api/quests` requests to FastAPI's `/quests` routes, removing the `/api` prefix.
Vite handles this rewrite in development and preview.

## Questlines

Questlines group existing quests in the order they are selected. The overview
and detail views use live progress from FastAPI. The trail map shows up to five
steps. Longer questlines use the list view.

For deployments, forward same-origin `/api/questlines` requests to FastAPI's
`/questlines` routes, removing the `/api` prefix. Vite handles this rewrite in
development and preview.

## Progress dashboard

The dashboard uses the signed-in user's quests, newest questline, and XP.
Completing a quest saves it immediately and updates the dashboard's progress.
Run the backend version that includes the `Award quest XP` commit.

For deployments, forward same-origin `/api/progress` requests to FastAPI's
`/progress` route. The existing `/api/quests` proxy also forwards quest
completion requests. Vite handles both in development and preview.

## Questline drafts

Open **Questlines → Generate with AI** to review a clearly labeled sample
draft. Edit its title, deadlines, and difficulties, add or remove steps, and
select **Save questline** to store it using the existing questline API.
The editor saves date-only deadlines at 11:59 PM in the browser's time zone.

The frontend has an optional live draft mode for eligible deployments.
It is off by default. The live request uses the same-origin
`/api/ai/questline-drafts` path, which Vite rewrites to FastAPI's
`/ai/questline-drafts` route. The Gemini key belongs in the backend.

## Browser tests

Start FastAPI with a disposable PostgreSQL database and run migrations as
described in the backend README. Use a test database because these journeys
create accounts and saved quests. The tests use the sample draft and need no
Gemini key.

From `frontend/`, run:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

Playwright starts Vite on port 5177. FastAPI defaults to
`http://127.0.0.1:8000`. Set `LIFEQUEST_API_ORIGIN` before running the tests
if your local FastAPI server uses a different port.

### Demo walkthrough

1. Register a test account and sign in.
2. Create a Hard quest, edit its title, and add it to a questline.
3. Complete it from the dashboard and show the 50 XP award and questline progress.
4. Sign out and back in to verify the XP and completed quest persist.
5. Open the sample draft, edit its steps, and save it as a new questline.

## Achievements

The Achievements page shows the signed-in account's earned and locked badges.
It requires the `Add achievement unlocks` backend commit and its database
migration. When deploying, forward same-origin `/api/achievements` to
FastAPI's `/achievements` route. Vite handles the rewrite locally.

## Suggested quests

Open a saved questline, then choose **View suggested quests** and **Get
suggestions**. Review a suggestion before keeping it as a standalone quest.
You can skip suggestions and undo a skip while you remain on the page.

This screen uses the backend's `POST /ai/quest-recommendations` endpoint.
The existing Vite proxy forwards the browser's `/api/ai` requests to FastAPI.

## Adventure journal and characters

Open **Open adventure journal** from the dashboard to see the latest seven
UTC days of XP, the current streak and completed quests. Select the account
portrait on desktop or **Choose character** on mobile to preview and save
one of four characters. The saved choice appears on the dashboard and sidebar.

Apply the backend migrations before using these screens. Vite forwards
`/api/journal` to `/journal` and `/auth/me` to FastAPI. Configure the same
routes when deploying the frontend.
