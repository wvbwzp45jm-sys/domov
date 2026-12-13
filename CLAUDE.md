# Domov

Rodinná webová appka Minie pro Vojtu a Aničku. Kód je tady, data se čtou z ~/minie. Pravidla Minie (~/minie/CLAUDE.md) platí i tady, hlavně: vzhled jen podle design systému Smaragd, žádný trezor, peníze ani soukromé věci.

## Jak pracujeme (štíhlý postup podle Studia, Vojta 13. 12. 2026)

Hlavní relace Domov je vývojář a vedoucí: rozhoduje, co se dělá, píše kód a hlásí Vojtovi. Na pomoc volá jen dva agenty, a jen když to dává smysl (každý stojí limity):

| Agent | Soubor | Model | Kdy |
|---|---|---|---|
| tester | .claude/agents/tester.md | haiku | po každé změně, kterou uvidí Vojta nebo Anička, před hlášením „hotovo“ |
| designér | .claude/agents/designer.md | sonnet | jen před větší změnou (brána 1) |

Když relace neběží v téhle složce, agenti se nenačtou sami. Pak zavolej obecného agenta (Agent, model podle tabulky) s pokynem „přečti a řiď se ~/kod/domov/.claude/agents/<agent>.md“ a se zadáním.

**Drobnosti** (text, číslo, odkaz, oprava chyby, dlaždice) dělám rovnou: změna, ověření, commit, krátká zpráva.

**Větší věci** (nová sekce, nová obrazovka, ovládání Home Assistantu, akce z appky) jdou přes brány, na každé čekám na Vojtovo OK:
1. **Návrh:** designér napíše navrhy/<nazev>.md (případně HTML náčrt). Vojtovi pošlu 3–5 řádků a 1–3 otázky s čísly.
2. **Náhled:** postavím to v appce, tester proklikne, Vojtovi pošlu snímek nebo odkaz.
3. **Hotovo:** opravy z testu, commit, zápis do STAV.md.

## Soubory

- STAV.md: co je hotové, co běží, co čeká a na koho (aktualizuju po každém kroku)
- ROZHODNUTI.md: s datem, kdo rozhodl, proč
- TEST.md: zápisy testera, nejnovější nahoře
- navrhy/: návrhy designéra
- NAVRH.md, REVIEW-2026-12-11.md: původní návrh a první review (historie)

## Technika

server.py (standardní knihovna, sám se znovu načte po změně), app/ (index.html, app.js, app.css, sw.js, manifest). Ostrý server: launchd cz.minie.domov na 127.0.0.1:8765, do mobilů přes Tailscale Serve. Zkušební servery nespouštět, ověřovat na ostrém. Při změně app/ zvýšit verzi cache v sw.js. Commity s řádkem Co-Authored-By.
