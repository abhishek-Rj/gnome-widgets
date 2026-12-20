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
