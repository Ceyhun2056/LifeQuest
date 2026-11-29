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

The dashboard uses sample quest data. Checking a quest previews its XP reward. Sign-in and registration are available at `/sign-in` and `/register`. Their forms validate locally and preview the submission state. They do not send or save credentials. Account API integration and the other feature routes are planned for later commits.

Design reference: [LifeQuest dashboard in Figma](https://www.figma.com/design/FgaIHwA3W78LLtwBGSg9lW?node-id=5-233).
