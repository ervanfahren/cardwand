<!--
How to use (for the board owner):
1. Copy everything below this comment into AGENTS.md in your project's code folder (create it if it doesn't exist).
2. Replace <project-name> with the project's folder name in ~/Projects/_papan/.
3. For Claude Code: CLAUDE.md in the same folder only needs the line @AGENTS.md
-->

## Task board

Tasks, rules, and notes for this project live in `~/Projects/_papan/` as Markdown files.
Read and write the files directly; the board app doesn't need to be running.

- Project: `~/Projects/_papan/<project-name>/`
- Your name on cards: `claude-code` (Claude Code), `codex` (Codex), `antigravity` (Antigravity), or `grok` (Grok).

Some file and folder names are Indonesian: `tugas` = tasks, `panduan` = guide, `memori` = memory. Keep them as they are.

### Before you work
Read these files in order. Skip any that don't exist. If they conflict, project files win over shared files.
1. `~/Projects/_papan/PANDUAN.md` (rules for all projects)
2. `~/Projects/_papan/MEMORI.md` (shared preferences and lessons)
3. `panduan.md` in the project folder
4. `memori.md` in the project folder

### Choosing a card
- One card = one file, `tugas/T-NNN.md`. If the owner mentions a number like `PAP-22`, the file is `tugas/T-022.md`.
  The prefix (`PAP`) tells you which project it is: see `prefix:` in each folder's `project.md`.
- Without a specific request, only take cards with your name in `agent:`, `status: ready`, and `archived: false`.
  Take `priority` high first, then medium, then low; if equal, the lowest number.
- If there is no such card, tell the owner. Don't take other cards.
- If the owner asks for a card in chat, work on that card. Fill in `agent:` if it's empty;
  if it names another agent, ask first.
- One card at a time.

### Card workflow
1. **Start:** set `status: in-progress` and `updated:` (format YYYY-MM-DD).
2. **Work** according to `## Description` and `## Definition of done`. If anything is unclear, ask first.
3. **Finish:** add one line at the end of `## Result notes`
   `- YYYY-MM-DD (your name): what changed, how to test it, what's still open.`
   Then set `status: needs-review` and `updated:`.
4. **Stuck:** leave `status: in-progress`, write the reason in `## Result notes`, and tell the owner.

`status` values: `backlog`, `ready`, `in-progress`, `needs-review`, `done`.
Only the owner sets `done`.

### Writing files safely
- Read the file again right before writing; the owner or another agent may have changed it.
- Change only the lines you need. Leave other fields alone, including ones you don't recognize.
- Don't change `title`, `## Description`, or `## Definition of done` unless asked
  (ticking items that are met is fine).
- Don't delete files or archive cards.
- If a file is malformed, report it. Don't fix it silently.
- Don't write passwords or API keys.
- If you can't write to `_papan` (for example, because of a sandbox), tell the owner.
  Don't make a copy of the board in another folder.

### Creating cards (only when asked)
Number = highest existing number + 1, including archived cards. Don't overwrite an existing file.

```markdown
---
title: "Short title"
status: backlog
priority: medium
agent: 
archived: false
created: YYYY-MM-DD
updated: YYYY-MM-DD
---
## Description

## Definition of done

## Result notes
```

### Memory
Add decisions or lessons that will help later sessions to the end of the project's `memori.md`
(create it if it doesn't exist): `- YYYY-MM-DD (your name): text`. One line per item; don't change old entries.
