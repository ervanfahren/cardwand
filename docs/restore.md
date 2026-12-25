# Restore an earlier version

While the board is open, everything in `~/Projects/_papan/` is saved to a local Git history: when the app opens, about 5 seconds after the last change, and at least once a minute. Changes made by agents are included. Changes made while the app is closed are saved as one version the next time it opens.

## Steps

This example restores card `T-026` in the project `my-app`. Wait about a minute after your last change, so the current version is saved too.

1. Open Terminal and go to the data folder:
   ```sh
   cd ~/Projects/_papan
   ```
2. List the versions of the file, newest first. The code at the start of each line identifies the version. Press `q` to exit.
   ```sh
   git log --date=local --format="%h  %ad  %s" -- my-app/tugas/T-026.md
   ```
3. Look at one version (replace `CODE`). This doesn't change the file.
   ```sh
   git show CODE:my-app/tugas/T-026.md
   ```
4. Restore it:
   ```sh
   git restore --source=CODE -- my-app/tugas/T-026.md
   ```

The restored version is saved as a new entry, so you can go back again the same way.

**Deleted file:** follow the same steps. The newest entry is the deletion, so use the code below it.

## Limits

- The history is in the hidden folder `_papan/.git` on the same Mac. It doesn't protect you if the Mac breaks or the whole folder is deleted.
- Saved content stays in the history after you delete a file. Never write passwords or API keys on the board.
- Avoid `git checkout CODE` and `git reset`. They can change the whole folder at once.
- If the data folder already has a Git repository that the app didn't create, the app leaves it alone and saves nothing.
- If saving fails, the app keeps working and shows "Auto-backup failed".
- Files the app can't read, and folders with their own Git repository, are not saved. The app shows "Not everything is backed up" and lists them.
