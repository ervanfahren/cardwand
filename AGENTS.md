# Guide for AI agents

Cardwand is a local Kanban board. Markdown files are the source of truth, and there is no database.

- `src/`: React interface. `server/papan.mjs`: local API, loaded by Vite as a plugin.
- `templates/`: rules and setup prompt that the app gives to new projects.
- Data is read from `~/Projects/_papan/`, or from `PAPAN_DIR` if it is set.

## Rules

- Test with a separate data folder: `PAPAN_DIR=/tmp/cardwand-test npm run dev`. Never test on the user's real board.
- Run `npm run build` and `npm test` before you say a change is finished.
- Read `DESIGN.md` before you change the interface. Text in the app is in English.
- Don't add libraries or services without approval.
- Keep the server on `127.0.0.1`, and keep its host and origin checks.
- Never put secrets or personal paths in the repository.
