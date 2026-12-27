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

   This installs the office without any modpack. If the user already has the Uma Musume modpack, it is updated along with it.

   It copies `mods/office` and `layouts/office.*` into Herdr's folder and first backs up what was there
   under `backups/`. If the user changed those files themselves, tell them where the backup is.
3. **Check it:** `herdr-app check <Herdr's folder>/mods/office` must say "check passed". With Herdr open,
   `herdr-app status` must list no errors. If `herdr-app` isn't on the PATH, skip this and say so.
4. **Show it:** ask before switching their layout. Then run `herdr-app do layout.switch --name office`, or have
   them press `Ctrl+Shift+L` until Office shows.
5. **Tell them** about the gear in the office bar: mode (Simple, Basic, V1, V2), Stay, full screen, alerts.

## Modpacks

`modpacks/uma-musume` is a separate, optional package (characters, trainers, track and beach; unofficial fan work). Never install it unasked: after
installing the office, say that it exists and that gear > Modpacks installs it. If the user wants you to do it, run its own installer: `powershell -ExecutionPolicy Bypass -File
modpacks\uma-musume\install.ps1`, or `sh modpacks/uma-musume/install.sh`. It goes into `mods/office/packs/uma` in Herdr's folder. Then the user picks who works there
with gear > Office > Characters. `-Remove` or `--remove` takes it out again, after a backup.

## Updating

The installed version is in `mods/office/version.json` in Herdr's folder; the newest is on the `main` branch. In a
clone, run `git pull` on `main` first, then install as above. Don't discard changes the user made in the clone.

## Leave to the user

- **Claude usage:** don't edit Claude Code's `settings.json` for it. The user connects it themselves with
  gear > AI usage > Claude > Connect, which shows the change first.
- Don't copy `shared.json`, `data/` or `settings.json` from another machine.

## Removing it

Have the user press Disconnect in gear > AI usage > Claude for every machine and switch to another layout. Then delete
`mods/office`, `layouts/office.json` and `layouts/office.svg` from Herdr's folder. Confirm before deleting.

Only the Uma Musume modpack: run its installer with `-Remove` or `--remove`. The office goes on without it.

## Changing the mod

- `main.js` views and clicks, `sim.js` the shared simulation, `ui.js` the bar, dialogs and agent window (`DOINGS` lists its buttons, `icons.js` draws them), `usage/` AI usage (`PROVIDERS` in
  `usage.js` lists the AIs). Never read logins, tokens or keys, and never show estimated numbers.
- `usage/codex.js` and `usage/codex.ps1` are untested with a real Codex install, and the session file format they read is
  undocumented. Once they are checked against one, update this note, the one above and the ones in `README.md`.
- Three styles draw the same office: V1 (`art.js`, `geometry.js`, saved as "animation"), Basic (`art-basic.js`,
  `geometry-basic.js`) and V2 (`art-lamp.js`, `geometry-lamp.js`, saved as "lamp"). Keep the saved names. Every new feature goes into all of them. `play.js` draws the play corner for all three.
- Keep the folder name `mods/office`: the layout, the commands and the saved settings use it.
- `pack.js` has the open slots for a pack: characters, extra people and more places to look at. When the office starts it looks for `packs/uma/` in the installed mod;
  without that folder the slots stay empty and it is the plain office. **The base never imports a pack's file**, only `pack.js` does; a pack may import
  the base's files. Test changes with and without the pack.
- The Modpacks tab: `modpacks.js` (jobs, on/off in shared `office.packsOff`), `modpackSettings` in `ui.js`, and `modpacks/modpack.ps1` and `.sh`, which download
  the main branch and run the modpack's own installer. Install and Update only work for what is on main. The list is `modpacks/index.json` on main, read by Reload list and kept in shared `office.packList`
  (`BUILT_IN` until then). `loadPacks` in `pack.js` switches them while the office runs, one at a time: there is one set of slots. Herdr reloads the office at every change in its folder, so installers move the finished folder in as one step.
- A new modpack is a folder in `modpacks/` with `pack/` (its `pack.js` fills the slots), `install.sh` and `install.ps1` (copy Uma Musume's and change the names), a README, and `version.json` with
  `version` (the oldest office it works with), `id` (its folder in `packs/`), `folder`, `name` and `what`. `modpacks/index.json` lists them all: the sync script writes it, don't edit it by hand.
- Keep `mods/office` here free of modpacks. `modpacks/uma-musume/pack/` is what goes into `packs/uma/` when someone installs that modpack, unofficial non-commercial fan work with original drawings; copy nothing from the game. Its `version.json` is the office version at its last change, which is also the oldest office it installs into. `pack.js` fills the slots,
  `cast.js` has the characters (saved as `office.cast`: uma / trainers; who has whom: `office.roles`) with their names and the colors of arms and legs,
  `pictures.js` places the pictures from `umas/` and plays the side view's films, `training.js` decides what trainees do (`briefing()`: the training plan, in both timelines at once; `lines.js`: what they say, special pairs), `grounds.js` draws the track and the beach (`scenery.js`: colors, sliding layers, and the countryside places of Basic and V1; `scenery-lamp.js`: V2's own stadium and harbor).
- Trainees are extra people in `sim.js` (see its top comment): a worker with `of`, its trainer's address, and no desk.
- Change its pictures in `modpacks/uma-musume/tools/draw-umas.py` (plain Python 3), then run in `modpacks/uma-musume`: `python3 tools/draw-umas.py pack/umas`; add
  `--sheet sheet.png` for a picture of everyone, `--side-sheet side.png` for the side view (8 frames per motion, `POSES`). A new character goes into both that file and `cast.js`.
  Dust, sand, water and the tire, in step with those 8 frames: `python3 tools/draw-gear.py pack/umas`.
- `opacity.js`: the window's opacity (`office.opacity`), written into the layout file. Only `canvas` gets the percentage, because backgrounds lie on
  top of each other. `theme()` then has clear colors, so views draw with `opacity.solid(theme())`. Keep `window_blur`, `colors` and
  `terminal_opacity` out of `layouts/office.json` here: they are one person's choice.
- `version.json`: raise `version` with every release, or the update check (`updates.js`) won't notice it.
- Herdr's own `AGENTS.md`, in its folder, explains mods and layouts. Always finish with `herdr-app check`.
