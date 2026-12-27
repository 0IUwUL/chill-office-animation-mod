#!/bin/sh
# Installs or updates the Office layout and mod for Herdr on macOS, Linux and WSL.
# Run: sh install.sh
# Modpacks are packages of their own, in modpacks/. This never adds one, but updates one that is installed already.
set -e
[ $# -eq 0 ] || { echo "Use: sh install.sh"; exit 1; }

here=$(cd "$(dirname "$0")" && pwd)
target=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
modpack="$here/modpacks/uma-musume"
# Claude usage already connected here: update its script too.
meter="$HOME/.local/share/herdr-office/usage/meter.sh"
if [ -f "$meter" ]; then cp "$here/mods/office/usage/meter.sh" "$meter"; fi

# In WSL with Herdr on Windows: the Windows installer does the rest.
if [ ! -d "$target" ] && [ -n "$WSL_DISTRO_NAME" ] && command -v powershell.exe >/dev/null; then
  exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(wslpath -w "$here/install.ps1")"
fi
if [ ! -d "$target" ]; then
  echo "Herdr's folder isn't there: $target"
  echo "Start Herdr once, then run this again."
  exit 1
fi

# Up to version 1.6 the Uma Musume characters were part of the office itself, in umas.
if [ -d "$target/mods/office/packs/uma" ] || [ -d "$target/mods/office/umas" ]; then had=1; else had=; fi

# Keep what was there.
backup="$target/backups/office-$(date +%Y-%m-%d-%H%M%S)"
for item in mods/office layouts/office.json layouts/office.svg; do
  [ -e "$target/$item" ] || continue
  mkdir -p "$backup/$(dirname "$item")"
  cp -R "$target/$item" "$backup/$item"
done
if [ -d "$backup" ]; then echo "Your previous version is in $backup"; fi

# The mod goes in before the layout that uses it.
mkdir -p "$target/mods/office" "$target/layouts"
cp -R "$here/mods/office/." "$target/mods/office/"
if [ "$had" ] && [ -d "$modpack" ]; then HERDR_APP_HOME="$target" sh "$modpack/install.sh" --with-office; fi
rm -rf "$target/mods/office/cast.js" "$target/mods/office/uma.js" "$target/mods/office/umas"
cp "$here/layouts/office.svg" "$here/layouts/office.json" "$target/layouts/"

echo "Installed in $target"
if [ "$had" ] && [ ! -d "$modpack" ]; then echo "The Uma Musume modpack was not updated: it isn't in this folder. Get it and run its own installer."
elif [ -z "$had" ] && [ -d "$modpack" ]; then echo "Optional, not installed: the Uma Musume modpack. See modpacks/uma-musume."; fi
echo "In Herdr, press Ctrl+Shift+L until the Office layout shows. The gear in the office bar has the settings."
