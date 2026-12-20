# chill-office-animation-mod

An animated office for [Herdr](https://herdr.dev): the `office` mod and the `office` layout.
This folder is the source of an install, not the live copy Herdr runs.

## Requirements

- **Herdr**, started at least once, with herdr-core (`hc`). Made with Herdr 0.1.21 and herdr-core 0.1.23; older
  versions are untested. Compare with `herdr-app --version` and `hc --version` when they are on the PATH.
- **Claude Code**: only for Claude's usage numbers (and to run you). They need a subscription such as Pro or Max.
- **Codex CLI**: only for Codex's usage numbers. Nothing to set up: the user presses Use in gear > AI usage > Codex.
  **Not tested yet with a real Codex install**, only with sample files. Tell the user so if they want to use it.
- **Git**: only to clone or pull.
- **Nothing else.** No Node.js, npm, Python or packages, and no build step: Herdr runs the JavaScript itself. Don't run
  `npm install` or add a `package.json`. The scripts need only PowerShell 5.1 (Windows) or `sh` (elsewhere).

If Herdr is missing, point the user to https://herdr.dev and let them install it. Don't install programs unasked.

## When the user asks you to install or update it

1. **Find where Herdr runs.** Its folder is `~/.config/herdr-app` (`%USERPROFILE%\.config\herdr-app` on
   Windows), or `$HERDR_APP_HOME`. If it doesn't exist, Herdr isn't installed or was never started: say so
   and stop. Don't create the folder yourself.
2. **Say what you will do**, then run the installer from this folder:
   - Windows: `powershell -ExecutionPolicy Bypass -File install.ps1`
   - macOS, Linux, WSL: `sh install.sh` (in WSL it installs into Herdr on Windows if that's where Herdr is)

   It copies `mods/office` and `layouts/office.*` into Herdr's folder and first backs up what was there
   under `backups/`. If the user changed those files themselves, tell them where the backup is.
3. **Check it:** `herdr-app check <Herdr's folder>/mods/office` must say "check passed". With Herdr open,
   `herdr-app status` must list no errors. If `herdr-app` isn't on the PATH, skip this and say so.
4. **Show it:** ask before switching their layout. Then run `herdr-app do layout.switch --name office`, or have
   them press `Ctrl+Shift+L` until Office shows.
5. **Tell them** about the gear in the office bar: mode (Simple, Basic, V1, V2), Stay, full screen, alerts.

## Updating

The installed version is in `mods/office/version.json` in Herdr's folder; the newest is on the `master` branch. In a
clone, run `git pull` on `master` first, then install as above. Don't discard changes the user made in the clone.

## Leave to the user

- **Claude usage:** don't edit Claude Code's `settings.json` for it. The user connects it themselves with
  gear > AI usage > Claude > Connect, which shows the change first.
- Don't copy `shared.json`, `data/` or `settings.json` from another machine.

## Removing it

Have the user press Disconnect in gear > AI usage > Claude for every machine and switch to another layout. Then delete
`mods/office`, `layouts/office.json` and `layouts/office.svg` from Herdr's folder. Confirm before deleting.

## Changing the mod

- `main.js` views and clicks, `sim.js` the shared simulation, `ui.js` the bar, dialogs and agent window (`DOINGS` lists its buttons, `icons.js` draws them), `usage/` AI usage (`PROVIDERS` in
  `usage.js` lists the AIs). Never read logins, tokens or keys, and never show estimated numbers.
- `usage/codex.js` and `usage/codex.ps1` are untested with a real Codex install, and the session file format they read is
  undocumented. Once they are checked against one, update this note, the one above and the ones in `README.md`.
- Three styles draw the same office: V1 (`art.js`, `geometry.js`, saved as "animation"), Basic (`art-basic.js`,
  `geometry-basic.js`) and V2 (`art-lamp.js`, `geometry-lamp.js`, saved as "lamp"). Keep the saved names. Every new feature goes into all of them. `play.js` draws the play corner for all three.
- Keep the folder name `mods/office`: the layout, the commands and the saved settings use it.
- `version.json`: raise `version` with every release, or the update check (`updates.js`) won't notice it.
- Herdr's own `AGENTS.md`, in its folder, explains mods and layouts. Always finish with `herdr-app check`.
