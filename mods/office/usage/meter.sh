#!/bin/sh
# Claude usage for the Herdr office (macOS, Linux, WSL).
# Claude Code runs this as its statusline command and gives it a JSON document. It keeps only the
# two plan limits, one small file per session next to this script:
#   <when they last changed> <5-hour %> <resets at> <weekly %> <resets at>
# Then it runs the person's own statusline, if they had one (then.sh), with the same input.
here=$(cd "$(dirname "$0")" && pwd) || exit 0
input=$(cat)
flat=$(printf '%s' "$input" | tr '\r\n\t' '   ')

# field <window> <name>: one number out of "window": { ... }, or "-"
field() {
  v=$(printf '%s\n' "$flat" | sed -n 's/.*"'"$1"'" *: *{\([^{}]*\)}.*/\1/p' | sed -n 's/.*"'"$2"'" *: *\([0-9][0-9.]*\).*/\1/p')
  printf '%s' "${v:--}"
}

id=$(printf '%s\n' "$flat" | sed -n 's/.*"session_id" *: *"\([A-Za-z0-9_-]*\)".*/\1/p')
now="$(field five_hour used_percentage) $(field five_hour resets_at) $(field seven_day used_percentage) $(field seven_day resets_at)"
if [ -n "$id" ] && [ "$now" != "- - - -" ]; then
  file="$here/$id.txt"
  was=
  [ -f "$file" ] && read -r _ was < "$file"
  # An idle session repeats old numbers: only a change counts as news.
  if [ "$was" != "$now" ]; then
    printf '%s %s\n' "$(date +%s)" "$now" > "$file.$$" 2>/dev/null && mv -f "$file.$$" "$file"
  fi
fi

[ -f "$here/then.sh" ] || exit 0
printf '%s' "$input" | sh "$here/then.sh"
