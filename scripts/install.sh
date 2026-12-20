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

# The clock widget needs Barlow Condensed Bold specifically (assets/fonts/)
# and it isn't installed system-wide here, so register it as a per-user font.
# GNOME Shell's own Pango font map is built once at process startup, so this
# still needs a session restart to take effect, same as any other code change.
FONT_DIR="${HOME}/.local/share/fonts"
mkdir -p "${FONT_DIR}"
cp -f "${REPO_DIR}/assets/fonts/BarlowCondensed-Bold.ttf" "${FONT_DIR}/"
fc-cache -f "${FONT_DIR}" >/dev/null
echo "Installed Barlow Condensed Bold to ${FONT_DIR}"
