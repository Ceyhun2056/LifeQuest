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

The dashboard uses sample quest data. Checking a quest previews its XP reward. Sign-in and registration are available at `/sign-in` and `/register`. Start the FastAPI backend and apply its migrations before opening those forms. Vite proxies `/auth` to `http://127.0.0.1:8000`. Set `LIFEQUEST_API_ORIGIN` in the environment or a local frontend `.env` file if the backend listens elsewhere. For a deployed frontend, forward same-origin `/auth` requests to FastAPI.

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
