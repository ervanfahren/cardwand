Connect this project to its code folder. You only do this once.

1. Open the project's main code folder (the main branch, not a worktree) in your AI coding agent.
2. Start a new session.
3. Click "Copy prompt" below and paste it there.
4. Review the changes, then approve the commit.
5. Check the result: open a new session in that project and ask "What are your To do cards?"

========== PROMPT ==========

Connect this repo to the project "{{name}}" on my task board. Explain things in simple terms, in the language I use with you.

- Project folder on the board: {{board}}/{{id}}/ (it already exists, don't overwrite its contents)
- Code folder: the main folder of this repo (not a worktree)

1. Make sure this repo really is for the project "{{name}}". If in doubt, ask me first.

2. In project.md in the board folder, set "repo:" to the path of this repo's main folder if it's empty. If there is no sentence about the project's purpose below the frontmatter, add one based on the existing documents.

3. Read {{template}}. Copy everything from the "Task board" heading (without the comment above it) to the end of AGENTS.md in the repo's main folder, then replace <project-name> with {{id}}, and ~/Projects/_papan with {{board}} if it's different. Create AGENTS.md if it doesn't exist. Don't change existing content. Skip this step if there is already a "Task board" or "Papan tugas" section.

4. Make sure CLAUDE.md contains the line @AGENTS.md. If not, add that one line without changing anything else. Create the file if it doesn't exist.

5. If any existing rules conflict with the board rules, report them to me. Don't fix them yourself.

6. Show me the changes, then ask me before committing. Commit only AGENTS.md and CLAUDE.md on the main branch. Don't push.

7. In the board folder, open the card "Connect this project to its work folder". Write the result in Result notes and set its status to needs-review.

8. Finally, suggest 3-5 first cards based on the state of this project, including unfinished work in its progress notes. Wait for my approval before creating the card files.
