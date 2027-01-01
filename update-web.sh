#!/bin/bash
# Copies the current web build into both iPhone versions in this project.
#
# Run it from the repo root, or from anywhere - it finds the repo from its own location:
#
#   ./update-web.sh                          # takes ./index.html from the repo root
#   ./update-web.sh path/to/index.html       # or a specific build
#   ./update-web.sh path/to/app.zip          # or a zip that has index.html inside
#
# It writes the same file to two places:
#   ios/BridgeGameCoach/Web/index.html    for the Xcode project (Mac only)
#   mobile/assets/index.html              for the Expo project (builds from Windows)
#
# The web build is one self-contained index.html (code, styles and card images inside it).
# After running this, rebuild the app: `npx eas-cli@latest build -p ios --submit`, or
# Cmd-R in Xcode.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC="${1:-$REPO_DIR/index.html}"

TARGETS=(
  "$REPO_DIR/ios/BridgeGameCoach/Web/index.html"
  "$REPO_DIR/mobile/assets/index.html"
)

if [ ! -e "$SRC" ]; then
  echo "error: $SRC does not exist"
  echo "usage: ./update-web.sh [index.html | app.zip]   (no argument uses $REPO_DIR/index.html)"
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

case "$SRC" in
  *.zip)
    unzip -q "$SRC" -d "$TMP_DIR"
    if [ -f "$TMP_DIR/index.html" ]; then
      BUILD="$TMP_DIR/index.html"
    else
      BUILD="$(find "$TMP_DIR" -maxdepth 3 -name index.html | head -n 1)"
    fi
    if [ -z "${BUILD:-}" ]; then
      echo "error: no index.html inside $SRC"
      exit 1
    fi
    ;;
  *)
    BUILD="$SRC"
    ;;
esac

if ! grep -q "Bridge Game Coach" "$BUILD"; then
  echo "warning: the build does not mention Bridge Game Coach - is it the right file?"
fi

for DEST in "${TARGETS[@]}"; do
  if [ -d "$(dirname "$DEST")" ]; then
    cp "$BUILD" "$DEST"
    echo "copied to $DEST"
  fi
done

VERSION="$(grep -o "Version</h3>[0-9.]*" "$BUILD" | head -n 1 | sed 's/.*>//')"
echo "web build ${VERSION:-unknown version} is in place in both iPhone versions."
echo "now rebuild the app: npx eas-cli@latest build -p ios --submit (or Cmd-R in Xcode)."
