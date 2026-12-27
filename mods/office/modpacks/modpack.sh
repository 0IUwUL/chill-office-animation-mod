#!/bin/sh
# Used by the Modpacks tab (modpacks.js) on macOS and Linux: gets a modpack from GitHub and runs its own installer, or removes one.
# sh modpack.sh install|remove <Herdr's folder> <id> <folder in modpacks/> <address of the .tar.gz>
set -e
action=$1; target=$2; id=$3; folder=$4; url=$5
if [ "$action" = remove ]; then
  packs="$target/mods/office/packs"
  if [ -d "$packs/$id" ]; then
    mkdir -p "$target/backups"
    mv "$packs/$id" "$target/backups/$folder-$(date +%Y-%m-%d-%H%M%S)"
    rmdir "$packs" 2>/dev/null || true
  fi
  exit 0
fi
temp=$(mktemp -d); trap 'rm -rf "$temp"' EXIT
stop() { echo "$1"; exit 1; }
if command -v curl >/dev/null; then
  status=$(curl -sSL -o "$temp/main.tar.gz" -w '%{http_code}' "$url" 2>/dev/null) || stop "Couldn't reach GitHub"
  case $status in 200) ;; 404) stop "Not found on GitHub. Is the repository public?" ;; *) stop "GitHub answered with error $status" ;; esac
elif command -v wget >/dev/null; then wget -q -O "$temp/main.tar.gz" "$url" || stop "Couldn't get it from GitHub"
else stop "This needs curl or wget"; fi
mkdir "$temp/all"; tar -xzf "$temp/main.tar.gz" -C "$temp/all" 2>/dev/null || stop "The download can't be read"
for found in "$temp"/all/*/modpacks/"$folder"; do :; done
[ -f "$found/install.sh" ] || stop "This modpack isn't on the main branch on GitHub yet"
HERDR_APP_HOME="$target" sh "$found/install.sh"
