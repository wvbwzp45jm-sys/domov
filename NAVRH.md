# Domov: rodinná appka Minie

Jedno místo pro Vojtu a Annu v mobilu: dnešek, nákupy, hlídače, domácnost a projekty. Minie v ní ukazuje to, co jinak píše do souhrnu. Ovládá se dál hlavně přes iMessage.

## Jak to funguje

- **Server:** `server.py`, jen standardní knihovna Pythonu (žádný cizí kód). Jen čte z ~/minie: `stav/`, `data/ceny/`, `projekty/` (povolené složky). Zapisuje jen odškrtnutí úkolu v data/ukoly-vojta.md (POST /api/ukol). Vzhled: design systém Smaragd (/design-system/).
- **Stránka:** `app/` (HTML, CSS, JS bez knihoven). Jde přidat na plochu iPhonu jako ikona (manifest, standalone).
- **Adresa:** výchozí 127.0.0.1:8765. Do telefonů přes Tailscale (`tailscale serve`), ne do celé sítě ani do internetu. Tailscale zatím na Macu není, nainstaluje ho Vojta.
- **Spuštění:** `python3 -I server.py`. Trvale až jako rutina přes schvalovač (launchd/cz.minie.domov.plist).

## Sekce (verze 0.1, 10. 12. 2026)

| Sekce | Co ukazuje | Odkud |
|---|---|---|
| Dnes | upozornění, počasí, kalendář, úkoly na týden, soutěže | stav/*.txt, stav/souteze-dnes.md |
| Nákupy | seznam Nákupy z Připomínek; Rohlík a pravidelné nákupy zatím jako místo | stav/pripominky.txt |
| Hlídače | LEGO (top nabídky), TV Sony (poslední měření), soundbary, knihy | projekty/lego-hlidac/data.json, data/ceny/ |
| Domácnost | domácí práce, Opravit, další seznamy; ovládání po Home Assistantu | stav/pripominky.txt |
| Projekty | rodokmen, LEGO, knihy, návody | projekty/ |

## Co nepatří do appky

Trezor, peníze, Vojtova práce, Fuji (jen Vojta), dárky jednoho pro druhého, soukromé chaty. Appku vidí oba.

## Další kroky

1. Tailscale na Macu a v obou iPhonech (Vojta), pak `tailscale serve` na port 8765.
2. Rutina cz.minie.domov přes schvalovač (server běží pořád, restart po pádu).
3. Akce z appky (odškrtnout úkol, „ok“ k nákupu): jen přes frontu, kterou zpracuje Minie, nikdy přímo platby ani objednávky.
4. Home Assistant (krok 10): stav fontánky, vysavač, hlavice.
5. Rohlík košík a pravidelné nákupy (kroky 7 a 8).
6. Knihy po exportu z Vojtova účtu, LEGO a knižní skener nově na hubu.
