# Uma Musume modpack

An optional add-on for the [Office mod](https://github.com/0IUwUL/chill-office-animation-mod) for Herdr. The office doesn't come with it
and works the same without it. This folder is all of the modpack: you can also get it on its own.

This is unofficial, non-commercial fan work. The pictures are original pixel art made for this mod, drawn with the characters' race outfits as reference.
Uma Musume and its characters belong to Cygames; see their [fan content guidelines](https://umamusume.com/fan-createdguide).

## Install, update or remove

This modpack runs code on your computer, with the same rights as you. Only install it from a source you trust.

The easiest way is in the office itself: gear > Modpacks. You can also do it from a terminal in this folder. You need the Office mod, at least the version
in this folder's `version.json`:

| | Windows | macOS, Linux or WSL |
|---|---|---|
| Install or update | `powershell -ExecutionPolicy Bypass -File install.ps1` | `sh install.sh` |
| Remove | `powershell -ExecutionPolicy Bypass -File install.ps1 -Remove` | `sh install.sh --remove` |

A version you had before goes to `backups` in Herdr's folder. Once the modpack is installed, the office's own installer updates it too.

## Use it

After installing, pick who works there: gear > Office > Characters. To pause the modpack without removing it, switch it off under gear > Modpacks.

| Characters | Who works there |
|---|---|
| Default | The office people, with your agents' names |
| Uma Musume | 24 characters, each with their own look and name |
| Trainers | The office people as trainers, each with an Uma Musume as trainee. Helpers have none |

It works in Basic, V1 and V2. Your agents aren't really renamed: the plain list and the tabs keep their names, and pointing at a worker shows both.
To give an agent another character, click its worker and press **Character**. If someone else has the one you pick, the two swap.

## Trainers and training

With **Trainers**, a trainee comes in shortly after her trainer, with or without work, and stays as long as they do. She trains most of the time, and in between she takes breaks in the
office and comes back to her trainer. Before each training her trainer gets up, goes through the plan with her from a clipboard and hands it to her. If the trainer is away from the desk, she waits a little, then goes without. Training takes energy. Trainees also spend time together: a friendly race, or cheering from the side.
The switch above the scene (in full screen: in the bar on top) shows the office, the track or the beach.
Basic and V1 train in the countryside: a grass track and an island beach. V2 trains in the city: a clay track in a stadium and a harbor,
whose light follows the time of day.

| Training | What she does |
|---|---|
| Speed | Sprints laps at the track |
| Stamina | Swims at the beach |
| Power | Pulls a tire at the track |
| Guts | Runs through the sand at the beach |
| Wisdom | Studies a book beside her trainer |
