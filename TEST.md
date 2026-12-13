# Testy Domova

Nejnovější nahoře. Zapisuje agent tester.

## 2026-12-13 · Přehled na mobilu (375×812)

**Výsledek: prošlo, bez blokujících chyb.** Ostrý server 127.0.0.1:8765. Před testem tester odregistroval service worker (0) a smazal cache (0).

Prošlo:
- Načtení z #/nakupy přesměruje na #/prehled (app.js, řádek 609).
- Dlaždice: Dnes → #/dnes; Úkoly → #/vic na kotvě #ukoly; Nákupy → #/nakupy; Domácnost → #/domov; Soutěže → #/vic na #souteze-stat; Rutiny → #/vic na #rutiny. Kotvy vedou na správnou kartu (nahoře). Šipka zpět (historie) vrací na Přehled.
- Projekty Rodokmen, LEGO hlídač a Knižní nákupy se otevřou v iframe na #/p/projekty/…; šipka vlevo nahoře vrátí na #/prehled.
- Čísla sedí s /api/prehled: Úkoly 13 (nehotových z 28), Soutěže 161 hráno (110 čeká na los), Knižní nákupy 13 nalezeno (stejně jako karta na stránce projektu). V kartě Čísla: 2 výhry, úspěšnost 3,9 %, 550 Kč ze soutěží.
- Šířka: scrollWidth = 375 na Přehledu i na cílových stránkách. Žádný prvek nepřesahuje 376 px.
- Dotykové plochy: dlaždice, odkazy i spodní navigace mají výšku i šířku aspoň 44 px.
- Žádná karta s chybou (hledáno „chyb / nespojila / nenačetl / undefined / NaN / null“, nic).

Chyby a poznámky:
- Vadí (kosmetika): dlaždice LEGO hlídač ukazuje „2 výhodných na Bazoši“ (marže ≥ 10 %), ale stránka LEGO hlídače ukazuje „0 příležitostí“ (zisk ≥ 500 Kč a marže ≥ 30 %). Jsou to jiné definice a dlaždice to neříká. Doporučení: sjednotit, nebo v dlaždici napsat, co se počítá. **Opraveno (Domov):** dlaždice i karta Čísla berou příležitosti z hlídače (stats.deals), cache domov-v9.
- Kosmetika, nepotvrzeno: v konzoli prohlížeče zůstává „An unknown error occurred when fetching the script“. Všechny soubory appky (app.js, app.css, sw.js, tokeny, komponenty, ikony, manifest, font) vracejí 200, takže zdroj je pravděpodobně v prohlížeči. Ověřit na telefonu.
- Snímek: screenshoty/test-prehled-2026-12-13.jpg (Přehled, 375×812).
- Netestováno: tmavý režim (zadání jen mobil).
