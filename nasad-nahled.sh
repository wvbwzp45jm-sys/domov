#!/bin/bash
# Zkopíruje nový Domov do náhledu Továrny, odkud ho ostrý Domov servíruje na
# http://127.0.0.1:8765/projekty/tovarna/domov-nova/ (s živým /api/prehled). Ostrý app/ se nemění.
# Service worker se v náhledu neregistruje (app.js ho registruje jen v kořeni /).
set -euo pipefail
# Zdroj: app-a/ do přepnutí, po přepnutí (prepni.sh smaže app-a/) app/.
KOREN="$(cd "$(dirname "$0")" && pwd)"
ZDROJ="$KOREN/app-a"; [ -d "$ZDROJ" ] || ZDROJ="$KOREN/app"
CIL="$HOME/minie/projekty/tovarna/nahledy/domov-nova"
mkdir -p "$CIL"
for f in index.html app.js app.css test.js sw.js manifest.webmanifest; do
  cp "$ZDROJ/$f" "$CIL/$f"
done
echo "Náhled: http://127.0.0.1:8765/projekty/tovarna/domov-nova/  (test: ?test=1)"
