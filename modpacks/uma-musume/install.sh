#!/bin/sh
# Installs, updates or removes the Uma Musume modpack for the Office mod, on macOS, Linux and WSL.
# Run: sh install.sh            to install or update
#      sh install.sh --remove   to remove it; the office stays
set -e
remove=; with_office=
case "$#:$1" in
  0:) ;;
  1:--remove) remove=1 ;;
  1:--with-office) with_office=1 ;; # the office's installer updates it along, and has made the backup
  *) echo "Use: sh install.sh [--remove]"; exit 1 ;;
esac

here=$(cd "$(dirname "$0")" && pwd)
target=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
# In WSL with Herdr on Windows: the Windows installer does it.
if [ ! -d "$target" ] && [ -n "$WSL_DISTRO_NAME" ] && command -v powershell.exe >/dev/null; then
  exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(wslpath -w "$here/install.ps1")" ${remove:+-Remove}
fi
office="$target/mods/office"
installed="$office/packs/uma"

if [ "$remove" ] && [ ! -d "$installed" ]; then echo "The Uma Musume modpack isn't installed. Nothing to remove."; exit 0; fi
if [ -z "$remove" ]; then
  if [ ! -f "$office/pack.js" ]; then
    echo "This modpack needs the Office mod (1.7 or newer), and it isn't in $target"
    echo "Install the office first: https://github.com/0IUwUL/chill-office-animation-mod"
    exit 1
  fi
  version() { sed -n 's/.*"version": *"\([0-9.]*\)".*/\1/p' "$1" 2>/dev/null; }
  has=$(version "$office/version.json"); needs=$(version "$here/version.json")
  if awk -v a="$has" -v b="$needs" 'BEGIN { split(a, x, "."); split(b, y, "."); for (i = 1; i <= 3; i++) if (x[i] + 0 != y[i] + 0) exit !(x[i] + 0 < y[i] + 0); exit 1 }'; then
    echo "This modpack is made for version $needs of the office, and yours is $has. Update the office first."
    exit 1
  fi
fi

if [ "$remove" ]; then
  backup="$target/backups/uma-musume-$(date +%Y-%m-%d-%H%M%S)"
  mkdir -p "$target/backups"; mv "$installed" "$backup"
  rmdir "$office/packs" 2>/dev/null || true
  echo "The Uma Musume modpack is removed and kept in $backup"
  echo "The office goes on without it."
  exit 0
fi

# Herdr reloads the office at every change in its folder, so the files are made ready beside it and moved in as one.
new="$target/.uma-musume-new-$$"; trap 'rm -rf "$new"' EXIT
mkdir -p "$new" "$office/packs"
cp -R "$here/pack/." "$new/"; cp "$here/version.json" "$new/"
old=
if [ -d "$installed" ]; then
  if [ "$with_office" ]; then old="$target/.uma-musume-old-$$"
  else old="$target/backups/uma-musume-$(date +%Y-%m-%d-%H%M%S)"; mkdir -p "$target/backups"; fi
  mv "$installed" "$old"
fi
if ! mv "$new" "$installed"; then
  if [ "$old" ]; then mv "$old" "$installed"; fi
  echo "The modpack's folder couldn't be put in place. Nothing changed."
  exit 1
fi
if [ "$with_office" ]; then if [ "$old" ]; then rm -rf "$old"; fi
elif [ "$old" ]; then echo "Your previous version is in $old"; fi
echo "The Uma Musume modpack is installed."
[ "$with_office" ] || echo "Pick who works there in Herdr: the gear in the office bar > Office > Characters."