#!/usr/bin/env bash
# Build the password-locked admin hub (static HTML) for tom-knowlton-portfolio.
#
# From the repository root (plaintext content stays outside the repo):
#   ADMIN_HUB_PASSWORD='...' bash tools/admin-hub/build-admin.sh \
#     --content /path/outside/repo/admin-hub-src/content --out .
#
# --content  folder with manifest.json and the markdown files it points at (plaintext, keep OUT of the repo)
# --out      where the ENCRYPTED site tree goes; pages land in <out>/portfolio/admin/...
#            Use the repository root so the pages replace portfolio/admin/.
# Env:
#   ADMIN_HUB_PASSWORD   required. Never hardcode it; never commit it.
#   ADMIN_HUB_SALT_FILE  file holding the 32-hex-char salt (default: salt.txt next to this script).
#                        Keep the same salt between builds so "Remember me" keeps working.
#   ADMIN_HUB_SYNCED     optional text for the "Last synced" line
#   ADMIN_HUB_KEEP_PLAIN optional dir to keep the plaintext HTML in (default: temp dir, deleted afterwards)
#   ADMIN_HUB_NODE_DIR   where node_modules lives (default: ~/.cache/admin-hub-node, installed on first run)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTENT=""; OUT=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --content) CONTENT="$2"; shift 2;;
    --out) OUT="$2"; shift 2;;
    *) echo "Unknown argument: $1" >&2; exit 2;;
  esac
done
[[ -n "$CONTENT" && -n "$OUT" ]] || { echo "Usage: ADMIN_HUB_PASSWORD=... $0 --content DIR --out DIR" >&2; exit 2; }
[[ -n "${ADMIN_HUB_PASSWORD:-}" ]] || { echo "ADMIN_HUB_PASSWORD is not set." >&2; exit 2; }
[[ -f "$CONTENT/manifest.json" ]] || { echo "No manifest.json in $CONTENT" >&2; exit 2; }

CONTENT="$(cd "$CONTENT" && pwd)"
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
case "$OUT" in "$CONTENT"|"$CONTENT"/*) echo "--out must not be inside --content (plaintext)." >&2; exit 2;; esac

SALT_FILE="${ADMIN_HUB_SALT_FILE:-$HERE/salt.txt}"
[[ -f "$SALT_FILE" ]] || { echo "Salt file not found: $SALT_FILE" >&2; exit 2; }
SALT="$(tr -d '[:space:]' < "$SALT_FILE")"
[[ "$SALT" =~ ^[0-9a-fA-F]{32}$ ]] || { echo "Salt must be 32 hex characters." >&2; exit 2; }

NODE_DIR="${ADMIN_HUB_NODE_DIR:-$HOME/.cache/admin-hub-node}"
if [[ ! -d "$NODE_DIR/node_modules/staticrypt" || ! -d "$NODE_DIR/node_modules/marked" ]]; then
  mkdir -p "$NODE_DIR"; cp "$HERE/package.json" "$NODE_DIR/package.json"
  (cd "$NODE_DIR" && npm install --no-audit --no-fund --silent)
fi
export ADMIN_HUB_NODE_DIR="$NODE_DIR"

WORK="$(mktemp -d)"
if [[ -n "${ADMIN_HUB_KEEP_PLAIN:-}" ]]; then
  PLAIN="$ADMIN_HUB_KEEP_PLAIN"; rm -rf "$PLAIN"; mkdir -p "$PLAIN"
  trap 'rm -rf "$WORK"' EXIT
else
  PLAIN="$(mktemp -d)"
  trap 'rm -rf "$WORK" "$PLAIN"' EXIT
fi

# 1) plaintext HTML
node "$HERE/build-admin.mjs" --content "$CONTENT" --out "$PLAIN"

# 2) encrypt every page: same password + same salt => one login unlocks all pages ("Remember me")
rm -rf "$OUT/portfolio/admin"; mkdir -p "$OUT/portfolio"
# run in a scratch dir so staticrypt's config file never lands in the output or the repo
( cd "$WORK" && STATICRYPT_PASSWORD="$ADMIN_HUB_PASSWORD" "$NODE_DIR/node_modules/.bin/staticrypt" "$PLAIN" -r \
    -d "$WORK/enc" \
    --salt "$SALT" \
    --short \
    --remember 30 \
    -t "$HERE/templates/login.html" \
    --template-title "Tom Knowlton – Admin" \
    --template-instructions "Private area. Enter the password to continue." \
    --template-button "Unlock" \
    --template-placeholder "Password" \
    --template-remember "Remember me on this device (30 days)" \
    --template-error "That password didn't work. Try again." \
    --template-color-primary "#1f2c6c" \
    --template-color-secondary "#e7eef6" ) >/dev/null

# staticrypt mirrors the input folder name under the output folder; copy it into place
# (some network-mounted folders refuse chmod; the file contents still copy fine, so verify by count instead)
cp -R --no-preserve=mode,ownership,timestamps "$WORK/enc/$(basename "$PLAIN")" "$OUT/portfolio/admin" 2>/dev/null || true
EXPECTED="$(find "$WORK/enc" -name '*.html' | wc -l)"
ACTUAL="$(find "$OUT/portfolio/admin" -name '*.html' | wc -l)"
[[ "$EXPECTED" -gt 0 && "$EXPECTED" == "$ACTUAL" ]] || { echo "Copy failed: expected $EXPECTED pages, found $ACTUAL" >&2; exit 1; }

echo "Encrypted $(find "$OUT/portfolio/admin" -name '*.html' | wc -l) pages into $OUT/portfolio/admin"
