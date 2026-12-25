# Using Cardwand

How to start, stop, back up, and restore Cardwand on your Mac.

## 1. The basics

- **Data folder:** tasks, guides, and memory are Markdown files in `~/Projects/_papan/`, separate from the app's code.
- **No internet or account needed:** everything stays on this Mac.
- **What you need:** Node.js (with `npm`) and Git. Run `npm install` in the code folder the first time, and again after an update.

## 2. Start the app

Each option opens the board at `http://127.0.0.1:5173`, which only this Mac can reach.

### Option A: Dock icon

Create the app once, from Terminal in the code folder:

```sh
./tools/make-dock-app.sh
```

This saves `~/Applications/Cardwand.app`. Drag it to the Dock. Clicking it starts the server if needed, then opens the browser. If you move the code folder, run the script again.

### Option B: `buka.command`

Double-click `buka.command` in the code folder.

### Option C: Terminal

```sh
npm run dev
```

> Don't use `npm run preview` for daily work. The server that reads your files only runs with `npm run dev`.

### Stop the app

- **Started from `buka.command` or Terminal:** press `Ctrl+C` there, or close the window.
- **Started from the Dock:** find the process on port `5173`, then stop it. Replace `PID` with the number in the `PID` column.
  ```sh
  lsof -iTCP:5173 -sTCP:LISTEN -n -P
  kill PID
  ```

After you update the app's code, reload the browser page yourself. Automatic reload is off so that it can't clear a form you're filling in.

## 3. Connect a project to an AI agent

1. Click **Add project**. The project folder and its first card are created for you.
2. Open that card and click **Copy prompt**.
3. Open the project's main code folder in your agent, start a new session, and paste the prompt. The agent adds the board rules to `AGENTS.md` and asks before it commits.

To change the prompt for future projects, edit `templates/setup-card.template.md`.

## 4. Where the app looks for your data

1. `PAPAN_DIR`, if this environment variable is set.
2. The folder you picked with **Choose folder**, saved in `~/Library/Application Support/Papan/settings.json`.
3. `~/Projects/_papan/`.

## 5. Back up and restore

### Restore an earlier version of a file

While the app is open, changes are saved to a Git history inside the data folder. Wait about a minute after your last change, then follow `docs/restore.md` in the code folder.

### Restore something you archived

- **Task:** open the project's **Archive** tab and restore it.
- **Project:** open `project.md` in the project's data folder and change `status: archived` to `status: active`.

### If the app can't find your data folder

- **You moved it:** click **Choose folder** on Home and pick the new place. The app accepts an empty folder or an existing data folder.
- **`PAPAN_DIR` is set:** move the folder back, or change `PAPAN_DIR`.
- **You picked the wrong folder:** delete `~/Library/Application Support/Papan/settings.json` and reload the page.

### Keep a copy somewhere else

The history is on the same Mac, so it won't help if the Mac breaks. Copy the whole data folder to another drive regularly, or use Time Machine. Never store passwords or API keys on the board.

## 6. Common problems

| What you see | Why | What to do |
|---|---|---|
| **Auto-backup failed**, mentions `.git/index.lock` | An earlier Git process stopped suddenly. | Make sure no other Git command is running, then delete `.git/index.lock` in the data folder. |
| **Auto-backup failed**, *already has its own Git repository* | The data folder has a repository the app didn't create. | The app leaves it alone. Move that repository, or use a new data folder. |
| **Auto-backup failed**, any other message | Git couldn't save the changes. | Check the Terminal window or `~/Library/Logs/cardwand.log`. |
| **Not everything is backed up** | A file can't be read, or a folder has its own Git repository. | Fix the file's permissions, or move that repository out of the data folder. |
| **Lost connection to the local server** | The server stopped. | Your typing is safe. Start the app again, then click **Try again**. |
| **Fix the problem in this card file first** | The card file is malformed. | Fix it in a text editor, or restore an earlier version. |
| **… items aren’t shown** | A folder or file name doesn't match the expected format, or `project.md` is missing. | Follow the reason shown. To hide an item on purpose, start its name with `_`. |
| **This card/file changed while you were editing it** | Someone else, such as an agent, changed the file. | Compare the versions, then click **Use latest version** (drops your draft) or **Save my version** (overwrites the file). |
| Port `5173` is already used | Another app is using it. | Close that app and try again. |
| The Dock icon says `npm was not found` or can't start | Node.js or the app's packages are missing. | Install Node.js, run `npm install` in the code folder, and check `~/Library/Logs/cardwand.log`. |
