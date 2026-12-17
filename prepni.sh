#!/bin/bash
# Přepnutí ostrého Domova na nový frontend (směr A): starý app/ do zaloha-pred-a/, app-a/ na místo app/.
# NESPOUŠTĚT bez pokynu vedoucí Továrny (po testech B4 a B5). Server se nerestartuje: servíruje app/ ze disku.
# Návrat: rm -rf app && cp -R zaloha-pred-a/app app
set -euo pipefail
cd "$(dirname "$0")"
[ -f app-a/index.html ] && [ -f app-a/app.js ] && [ -f app-a/sw.js ] || { echo "Chybí app-a/, nic nedělám."; exit 1; }
[ -e zaloha-pred-a ] && { echo "zaloha-pred-a/ už existuje, nic nedělám (smaž ji nebo přejmenuj)."; exit 1; }
node --check app-a/app.js && node --check app-a/sw.js
# Verze cache musí být vyšší než ve starém sw.js, jinak telefony podrží starou appku.
stara=$(sed -n 's/.*"domov-v\([0-9]*\)".*/\1/p' app/sw.js); nova=$(sed -n 's/.*"domov-v\([0-9]*\)".*/\1/p' app-a/sw.js)
[ -n "$stara" ] && [ -n "$nova" ] && [ "$nova" -gt "$stara" ] || { echo "Verze cache v app-a/sw.js ($nova) musí být vyšší než v app/sw.js ($stara)."; exit 1; }
mkdir zaloha-pred-a
cp -R app zaloha-pred-a/app
rm -rf app.nova && cp -R app-a app.nova
mv app app.stara && mv app.nova app && rm -rf app.stara
echo "Přepnuto: app/ = nový Domov A (cache domov-v$nova), starý je v zaloha-pred-a/app."
curl -s -o /dev/null -w "Ověření: / %{http_code}\n" http://127.0.0.1:8765/ || true
curl -s -o /dev/null -w "Ověření: /api/prehled %{http_code}\n" http://127.0.0.1:8765/api/prehled || true
