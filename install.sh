#!/bin/sh
# Installs or updates the Office layout and mod for Herdr on macOS, Linux and WSL.
# Run: sh install.sh
set -e
here=$(cd "$(dirname "$0")" && pwd)
target=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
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
cp "$here/layouts/office.svg" "$here/layouts/office.json" "$target/layouts/"

echo "Installed in $target"
echo "In Herdr, press Ctrl+Shift+L until the Office layout shows. The gear in the office bar has the settings."