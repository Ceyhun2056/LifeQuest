# LifeQuest AI-use disclosure

CSCI 3509 | Group 7 | Jeyhun Naghiyev and Mahammad Mammadli

For our term project, we used three AI tools during development and preparation.

## Codex

We used Codex to help write and refactor code, troubleshoot issues, and revise our documentation and presentation. We reviewed the code changes, ran automated checks, and checked the technical explanations against our repository.

## Gemini API

We initially used the Gemini API for the questline drafting feature. During development, we replaced it with the Groq API. We reviewed the prototype’s draft request and response handling before we switched providers.

## Groq API

We use the Groq API in the final version to generate editable questline drafts and suggest next quests. Our backend checks the shape of the response and validates draft dates. The user can edit the draft before saving it. Our automated backend tests use simulated provider responses to check valid output, rejection of invalid output, timeouts, and saving after review. We keep the API key in the backend environment.
