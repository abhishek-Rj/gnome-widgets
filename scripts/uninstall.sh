#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UUID="gnome-widgets@abhishekraj.xyz"
EXT_DIR="${HOME}/.local/share/gnome-shell/extensions"
LINK="${EXT_DIR}/${UUID}"

if command -v gnome-extensions >/dev/null 2>&1; then
  gnome-extensions disable "${UUID}" 2>/dev/null || true
fi

if [ -L "${LINK}" ]; then
  rm -f "${LINK}"
  echo "Removed ${LINK}"
elif [ -e "${LINK}" ]; then
  echo "Refusing to remove non-symlink at ${LINK}" >&2
  exit 1
else
  echo "${LINK} does not exist; already uninstalled"
fi

# Reverse the per-user font installs for the clock and calendar widgets.
FONT_DIR="${HOME}/.local/share/fonts"
for font in BarlowCondensed-Bold.ttf Inter_18pt-Bold.ttf; do
  if [ -f "${FONT_DIR}/${font}" ]; then
    rm -f "${FONT_DIR}/${font}"
    echo "Removed ${FONT_DIR}/${font}"
  fi
done
if [ -d "${FONT_DIR}" ]; then
  fc-cache -f "${FONT_DIR}" >/dev/null
fi
