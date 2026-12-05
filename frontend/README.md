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
