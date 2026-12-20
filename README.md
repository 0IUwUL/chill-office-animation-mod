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

Gear > Office > Updates > Check compares your version with the `master` branch on GitHub. It only looks when
you press it, and installs nothing.

To update, get the new version of this folder and run the script again. It keeps your previous version in
`backups` in Herdr's folder, and your settings stay as they are.

## Styles

| Style | Look |
|---|---|
| Simple | The plain list of agents |
| Basic | A flat office in your theme's colors |
| V1 | A pixel art office |
| V2 | The pixel art office where light shows who matters, with doors between the rooms. Whoever needs you sits under a lit lamp while the rest goes dim, and idle desks shrink. Each project has its own rug, usage fills water tanks, and the room follows the time of day |

In every style, workers on a break can feed the fish or pet the cat. With enough room there is also an arcade machine, a plant
to water and a ping-pong table.

## Settings

The gear in the office bar has everything: mode, Stay, full screen, usage alerts and connections.
They belong to each machine, so set them once on every one.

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
