#!/bin/bash
# Přepnutí ostrého Domova na nový frontend (směr A): app-a/ se stane app/ a app-a/ zmizí.
# NESPOUŠTĚT bez pokynu vedoucí Továrny (po testech B4 a B5). Server se nerestartuje: servíruje app/ ze disku.
#
# Co udělá:
#   1. ověří, že app/ a app-a/ nemají necommitnuté změny a že verze cache v app-a/sw.js je vyšší než v app/sw.js
#   2. zapamatuje si commit před přepnutím (zaloha-pred-a/NAVRAT.txt) a pro jistotu zkopíruje starý app/ do zaloha-pred-a/
#   3. dá obsah app-a/ do app/, app-a/ smaže z gitu i z disku a vše commitne (v gitu zůstane jen app/)
#   4. ověří, že server vrací / i /api/prehled a že /sw.js má novou verzi cache
# Další vývoj a nasad-nahled.sh pak jdou z app/.
#
# Návrat (přes git):  ./prepni.sh --zpet   (vrátí app/ i app-a/ přesně do stavu před přepnutím a commitne)
set -euo pipefail
cd "$(dirname "$0")"
HOST="http://127.0.0.1:8765"
EMAIL=$(git config user.email || echo "minie@localhost")

if [ "${1:-}" = "--zpet" ]; then
  [ -f zaloha-pred-a/NAVRAT.txt ] || { echo "Chybí zaloha-pred-a/NAVRAT.txt, nevím, kam se vrátit."; exit 1; }
  pred=$(cat zaloha-pred-a/NAVRAT.txt)
  git rm -r -q app            # i soubory, které starý app/ neměl (git checkout by je nechal)
  git checkout "$pred" -- app app-a
  git -c user.name=Minie -c user.email="$EMAIL" commit -q -m "Domov: návrat na starý frontend (stav $pred)" -- app app-a
  echo "Vráceno na $pred: app/ = starý Domov, app-a/ zpět. zaloha-pred-a/ smaž nebo přejmenuj ručně před dalším přepnutím."
  curl -s -o /dev/null -w "Ověření: / %{http_code}\n" "$HOST/" || true
  exit 0
fi

[ -f app-a/index.html ] && [ -f app-a/app.js ] && [ -f app-a/sw.js ] || { echo "Chybí app-a/ (už přepnuto?), nic nedělám."; exit 1; }
[ -e zaloha-pred-a ] && { echo "zaloha-pred-a/ už existuje, nic nedělám (přejmenuj ji)."; exit 1; }
[ -z "$(git status --porcelain -- app app-a)" ] || { echo "app/ nebo app-a/ má necommitnuté změny, nic nedělám."; git status --short -- app app-a; exit 1; }
node --check app-a/app.js && node --check app-a/sw.js
stara=$(sed -n 's/.*"domov-v\([0-9]*\)".*/\1/p' app/sw.js); nova=$(sed -n 's/.*"domov-v\([0-9]*\)".*/\1/p' app-a/sw.js)
[ -n "$stara" ] && [ -n "$nova" ] && [ "$nova" -gt "$stara" ] || { echo "Verze cache v app-a/sw.js ($nova) musí být vyšší než v app/sw.js ($stara)."; exit 1; }

pred=$(git rev-parse HEAD)
mkdir zaloha-pred-a
echo "$pred" > zaloha-pred-a/NAVRAT.txt
cp -R app zaloha-pred-a/app

# app/ dostane přesně obsah app-a/ (soubory navíc ve starém app/ zmizí), pak app-a/ pryč
git rm -r -q app
mkdir app
cp -R app-a/. app/
git rm -r -q app-a
[ -d app-a ] && find app-a -depth -type d -empty -delete 2>/dev/null || true
git add app
git -c user.name=Minie -c user.email="$EMAIL" commit -q -m "Domov: přepnutí na nový frontend A (app-a → app, cache domov-v$nova)

Návrat: ./prepni.sh --zpet (git checkout $pred -- app app-a)" -- app app-a
echo "Přepnuto: app/ = nový Domov A (cache domov-v$nova), commit $(git rev-parse --short HEAD). Před přepnutím: $pred"

chyba=0
for cesta in / /api/prehled; do
  kod=$(curl -s -o /dev/null -w "%{http_code}" "$HOST$cesta" || echo 000)
  echo "Ověření: $cesta $kod"; [ "$kod" = 200 ] || chyba=1
done
if curl -s "$HOST/sw.js" | grep -q "domov-v$nova"; then echo "Ověření: /sw.js má domov-v$nova"; else echo "POZOR: /sw.js nemá domov-v$nova"; chyba=1; fi
[ "$chyba" = 0 ] || { echo "Něco nesedí. Návrat: ./prepni.sh --zpet"; exit 1; }
