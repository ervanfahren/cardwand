# Cardwand

A local task board for one person and their AI agents. Every task, rule, and note is a Markdown file on your Mac, so you and your agents read and write the same thing.

![Project board with five columns from Backlog to Done](docs/images/board.webp)

- One Kanban board per project
- A shared guide and memory page for each project
- Works with Claude Code, Codex, Antigravity, and Grok
- No account, no database, no cloud

## Requirements

- macOS (the launcher and folder picker are Mac only)
- [Node.js](https://nodejs.org) 22.18 or newer, and Git
- At least one AI coding agent, if you want agents to work on your tasks

## Install

```sh
git clone https://github.com/ervanfahren/cardwand.git
cd cardwand
npm install
npm run dev -- --open
```

After the first install, you can also double-click `buka.command` to open the board.

To add a Dock app:

```sh
./tools/make-dock-app.sh
```

## How it works

```mermaid
flowchart LR
  A[Add a project] --> B[Connect its code folder] --> C[Add tasks] --> D[Move to To do] --> E[Agent works] --> F[Needs review] --> G[You mark it Done]
  F -- needs changes --> D
```

### 1. Add a project

Click **Add project** and enter a name. The board creates a folder for it in `~/Projects/_papan/`. You can choose a different data folder from Home.

### 2. Connect it to your code

A new project starts with one card: **Connect this project to its work folder**. Open it, click **Copy prompt**, and paste the prompt into an agent session in your code folder. The agent adds the board rules to `AGENTS.md` and asks before it commits.

To do this by hand, follow the comment at the top of [`templates/AGENTS.template.md`](templates/AGENTS.template.md).

### 3. Add tasks

Click **Add task**. Write what you want in the description, and how you'll know it's finished in the definition of done. Choose a priority and who it's assigned to.

### 4. Move tasks to "To do"

Agents only pick up cards that are in **To do** and assigned to them. Drag a card, or focus it and press Option + arrow keys.

### 5. Start your agent

In your code folder, ask:

```text
Work on your To do cards.
```

The agent takes one card at a time, moves it to **In progress**, then to **Needs review** with a note on what changed and how to test it.

### 6. Review

Test the result. Mark the card **Done**, or move it back to **To do** and say what to change. Only you mark cards as done.

### Optional: several agents at once

You can use Orca to run agents in parallel, each in its own copy of the project. One agent coordinates and asks before merging. The board works without Orca.

## Your data

| What | Where |
| --- | --- |
| Tasks | `~/Projects/_papan/<project>/tugas/T-001.md` |
| Project rules and notes | `panduan.md` and `memori.md` in the project folder |
| Rules and notes for all projects | `PANDUAN.md` and `MEMORI.md` in the data folder |

Some names are Indonesian: *papan* means board, *tugas* tasks, *panduan* guide, and *memori* memory.

The data folder is separate from this repository. While the board is open, changes are saved to a local Git history. To bring back an earlier version of a file, see [`docs/restore.md`](docs/restore.md).

## Development

```sh
npm run build   # type check and build
npm test        # server tests
```

Built with TypeScript, React, Vite, Tailwind, and a small Node.js server. To use a test data folder:

```sh
PAPAN_DIR=/path/to/copy npm run dev
```

## Status

A personal project, built for one user. It has no sign-in and only listens on `127.0.0.1`, so run it on your own computer and don't put it on a public server.

The code was written by AI agents, with product design and review by [ervanfahren](https://github.com/ervanfahren). To report a bug or suggest a change, see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

[MIT](LICENSE). The bundled Inter font uses the [SIL Open Font License](public/fonts/OFL.txt).

Claude, Codex, Antigravity, and Grok names and logos belong to their owners. They only show which agent a card is assigned to. Cardwand is not affiliated with or endorsed by those companies.
