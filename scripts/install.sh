#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UUID="gnome-widgets@abhishekraj.xyz"
EXT_DIR="${HOME}/.local/share/gnome-shell/extensions"
LINK="${EXT_DIR}/${UUID}"

glib-compile-schemas "${REPO_DIR}/schemas"

mkdir -p "${EXT_DIR}"

if [ -L "${LINK}" ]; then
  rm -f "${LINK}"
elif [ -e "${LINK}" ]; then
  echo "Refusing to replace non-symlink at ${LINK}" >&2
  exit 1
fi

ln -s "${REPO_DIR}" "${LINK}"
echo "Linked ${LINK} -> ${REPO_DIR}"

# The clock needs Barlow Condensed Bold and the calendar needs Inter Bold
# (assets/fonts/), so register both as per-user fonts. GNOME Shell's own Pango
# font map is built once at process startup, so this still needs a session
# restart to take effect, same as any other code change.
FONT_DIR="${HOME}/.local/share/fonts"
mkdir -p "${FONT_DIR}"
for font in BarlowCondensed-Bold.ttf Inter_18pt-Bold.ttf; do
  cp -f "${REPO_DIR}/assets/fonts/${font}" "${FONT_DIR}/"
  echo "Installed ${font} to ${FONT_DIR}"
done
fc-cache -f "${FONT_DIR}" >/dev/null
