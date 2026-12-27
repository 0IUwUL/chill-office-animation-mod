# chill-office-animation-mod

A layout for [Herdr](https://herdr.dev) with an animated office in the sidebar: every agent is a
worker with a desk. Agents that start helpers become team leads, hold meetings and hand out work.
Workers take breaks, and the office shakes when your AI plan's usage gets high.

## What you need

| | Needed for | Notes |
|---|---|---|
| [Herdr](https://herdr.dev) | everything | Start it once before installing. Its terminal engine, herdr-core, is needed too: Herdr's welcome screen helps you set it up. Made with Herdr 0.1.21 and herdr-core 0.1.23; older versions are untested. |
| [Claude Code](https://code.claude.com/docs) | Claude's usage numbers, and installing with Claude | Optional. The numbers need a Claude subscription, such as Pro or Max. Made with 2.1.353. |
| Codex CLI | Codex's usage numbers | Optional. Needs a ChatGPT plan. **Not tested yet with a real Codex install.** |
| Git | cloning this repository | Optional: you can also download it as a ZIP from GitHub. |

**No Node.js, npm, Python or other packages.** Herdr runs the mod's JavaScript itself, and there is nothing to
build. The scripts use what comes with the system: PowerShell 5.1 on Windows, `sh` on macOS, Linux and WSL.

## Install with Claude

Clone this repository, open Claude Code in its folder and say "install this". `CLAUDE.md` tells Claude how.

## Install or update yourself

1. Check that you have what you need (above), and that Herdr was started once.
2. Open a terminal in this folder and run:
   - Windows: `powershell -ExecutionPolicy Bypass -File install.ps1`
   - macOS, Linux or WSL: `sh install.sh` (in WSL it also finds Herdr on Windows)
3. In Herdr, press `Ctrl+Shift+L` until the Office layout shows.
4. Pick Basic, V1 or V2 in the office bar.

Want more? The [Uma Musume modpack](#modpacks-optional) is a separate package. The office never installs it by itself.

Gear > Office > Updates > Check compares your version with the `main` branch on GitHub. It only looks when
you press it, and installs nothing.

To update, get the new version of this folder and run the script again. It keeps your previous version in
`backups` in Herdr's folder, and your settings stay as they are. A modpack you have installed is updated along with it.

## Styles

| Style | Look |
|---|---|
| Simple | The plain list of agents |
| Basic | A flat office in your theme's colors |
| V1 | A pixel art office |
| V2 | The pixel art office where light shows who matters, with doors between the rooms. Whoever needs you sits under a lit lamp while the rest goes dim, and idle desks shrink. Each project has its own rug, usage fills water tanks, and the room follows the time of day |

In every style, workers on a break can feed the fish or pet the cat. With enough room there is also an arcade machine, a plant
to water and a ping-pong table.

## Modpacks (optional)

The office comes with its office people, and is complete that way. Modpacks add to it. Each is a package of its own in `modpacks`, with its own
installer, and nothing of it is in the office until you install it.

| Modpack | What it adds |
|---|---|
| [Uma Musume](modpacks/uma-musume/README.md) | 24 characters, trainers with trainees, and a track and a beach to train at. Unofficial, non-commercial fan work |

Gear > Modpacks in the office has it all: **Reload list** looks at this repository's main branch for new modpacks and updates; then there are **Install**, **Update**,
a switch to turn one on or off (one at a time), and **Remove**. Install and Update download the modpack from the main branch and run its installer. Nothing is downloaded or
looked up until you press a button.

> **Modpacks run code on your computer.** Like the office itself, a modpack and its installer run with the same rights as you, without a sandbox, and Install and Update take
> whatever is on this repository's main branch at that moment. Only install modpacks you trust. On Windows the scripts are started with `-ExecutionPolicy Bypass`, which counts
> for that one run and doesn't change your computer's setting.

Or run the modpack's installer yourself from this folder, after installing the office:

- Windows: `powershell -ExecutionPolicy Bypass -File modpacks\uma-musume\install.ps1`
- macOS, Linux or WSL: `sh modpacks/uma-musume/install.sh`

Then pick who works there with gear > Office > Characters. The same command with `-Remove` (Windows) or `--remove` takes it out again.

## Settings

The gear in the office bar has everything: mode, opacity, Stay, full screen, usage alerts and connections.
They belong to each machine, so set them once on every one.

**Opacity** (0 to 100%, also behind the half-filled circle in the bar) makes Herdr's window see-through, with what is behind it blurred. Text stays solid, and so do dialogs and the
V1 and V2 office. It adds `window_blur`, `colors` and `terminal_opacity` to your layout file; 100% takes them out again. It works in your
own layouts (Office is one), not in the ones Herdr ships, and only where the system can blur windows. Tested on Windows 11.

## Full screen

The ⤢ button opens the office in its own tab. Click it again to go back to the sidebar office and the tab you were on.
The bar on top switches between Basic, V1 and V2 there too; Simple closes full screen and shows the plain list.

## Clicking a worker

Click a worker (or their desk) for a small window of things they can do: take a break (water, coffee, lunch, a book, outside)
or have some fun (arcade, ping-pong, fish, cat, plant). What isn't possible right now is dimmed; point at it to see why.
**Show work** opens their session in a tab. In the sidebar office the click opens that tab right away too; full screen stays open, and
the window closes when you go to another tab. Ping-pong asks who to play
with: a colleague you pick, anyone free (someone without work first, then a colleague at their desk), or solo. Players can't be sent elsewhere until the game is over. In an earthquake or at the end of the world they panic like everyone else, then finish the game. A session from another space gets an extra live tab here; closing that tab leaves the session
running. Drag a worker to pick them up.

## AI usage (optional)

Gear > AI usage has a page for each AI. **Board on the wall** picks what the board shows: Claude, Codex, or All side by side.
**Check for new numbers every** (on the Claude page) sets how often Claude's numbers are collected: 30 to 3600 seconds or 1 to 60 minutes, 30 seconds at first. Press **Save** (or Enter) to apply it.
The alerts follow one AI: press **Use** on its page.

| AI | Usage numbers |
|---|---|
| Claude Code | Yes, after you press Connect (below) |
| Codex CLI | Yes. Read from the session files Codex saves; nothing to connect. Tested with sample files, not yet with a real Codex install |

The office never asks for a login, token or API key, and never guesses a number.

### Claude

Gear > AI usage > Claude > Connect. This changes one entry, `statusLine`, in Claude Code's `settings.json`,
so a small script can save how much of your 5-hour and weekly limits is used. A statusline you already
have keeps working. Nothing is sent anywhere. A copy of the file is kept beside it, and Disconnect puts
your statusline back. It needs a Claude subscription, such as Pro or Max. If you connected other
machines (WSL, SSH), press Disconnect and Connect for those after an update.

## Remove

1. Gear > AI usage > Claude > Disconnect, for every machine.
2. Switch to another layout with `Ctrl+Shift+L`.
3. In Herdr's folder (`~/.config/herdr-app`), delete `layouts/office.json`, `layouts/office.svg` and `mods/office`.

## Tested

Made and used on Windows 11 with WSL. The office should work the same on macOS and Linux, but hasn't
been tried there yet.

**Codex usage isn't tested with a real Codex install yet**, only with sample files. Codex's file format isn't officially
documented, so the numbers may be missing or wrong, and a Codex update could break them.
