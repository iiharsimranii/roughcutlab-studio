#!/bin/sh
# Builds ~/Downloads/roughcutlab-deploy.zip from the last commit: the app, plus the server
# setup script and guide at the top level. Settings (api/config.php) and data are never
# included. Run after committing:  sh tools/make-deploy.sh
set -e
cd "$(dirname "$0")/.."
OUT="${1:-$HOME/Downloads/roughcutlab-deploy.zip}"
TMP="$(mktemp -d)"
git archive --format=tar HEAD | tar -x -C "$TMP"
cp deploy/oracle-setup.sh deploy/ORACLE.md "$TMP/"
rm -rf "$TMP/tools" "$TMP/deploy" "$TMP/router.php" "$TMP/start.sh" "$TMP/start-demo.sh" "$TMP/start-public.sh" "$TMP/api/config.local.php" "$TMP/.gitignore"
rm -f "$OUT"
(cd "$TMP" && zip -qr "$OUT" .)
rm -rf "$TMP"
echo "built $OUT ($(du -h "$OUT" | cut -f1))"
