#!/bin/bash
# Copies the current web build into the iOS app bundle.
#
# Run it from the repo root, or from anywhere - it finds the repo from its own location:
#
#   ./ios/update-web.sh                          # takes ./index.html from the repo root
#   ./ios/update-web.sh path/to/index.html       # or a specific build
#   ./ios/update-web.sh path/to/app.zip          # or a zip that has index.html inside
#
# The web build is one self-contained index.html (code, styles and card images inside it).
# After running this, build the app in Xcode again (Cmd-R). Nothing else to do.
set -euo pipefail

IOS_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$IOS_DIR/.." && pwd)"
DEST_DIR="$IOS_DIR/BridgeGameCoach/Web"
DEST="$DEST_DIR/index.html"

SRC="${1:-$REPO_DIR/index.html}"

if [ ! -e "$SRC" ]; then
  echo "error: $SRC does not exist"
  echo "usage: ./ios/update-web.sh [index.html | app.zip]   (no argument uses $REPO_DIR/index.html)"
  exit 1
fi

if [ "$(cd "$(dirname "$SRC")" && pwd)/$(basename "$SRC")" = "$DEST" ]; then
  echo "already in place: $DEST"
  exit 0
fi

mkdir -p "$DEST_DIR"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

case "$SRC" in
  *.zip)
    unzip -q "$SRC" -d "$TMP_DIR"
    if [ -f "$TMP_DIR/index.html" ]; then
      FOUND="$TMP_DIR/index.html"
    else
      FOUND="$(find "$TMP_DIR" -maxdepth 3 -name index.html | head -n 1)"
    fi
    if [ -z "${FOUND:-}" ]; then
      echo "error: no index.html inside $SRC"
      exit 1
    fi
    cp "$FOUND" "$DEST"
    ;;
  *)
    cp "$SRC" "$DEST"
    ;;
esac

if ! grep -q "Bridge Game Coach" "$DEST"; then
  echo "warning: the copied file does not mention Bridge Game Coach - is it the right build?"
fi

VERSION="$(grep -o "Version</h3>[0-9.]*" "$DEST" | head -n 1 | sed 's/.*>//')"
echo "web build copied to $DEST${VERSION:+ (version $VERSION)}"
echo "now build the app in Xcode (Cmd-R)."
