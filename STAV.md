# Stav Domova

Aktualizováno 13. 12. 2026.

## Hotové
- Sekce Přehled (úvodní rozcestník), Dnes, Nákupy, Domácnost, Víc. Appka se vždy otevírá na Přehledu (i po 10 min na pozadí).
- Přehled: dlaždice s čísly (Dnes, Úkoly, Nákupy, Domácnost, Soutěže, Rutiny) a rovnou na projekty (Rodokmen, LEGO hlídač, Knižní nákupy). Karta Čísla, karta podílu na limitu Claude.
- Statistiky soutěží z ~/minie/stav/souteze-statistiky.json (zapisuje relace Soutěže).
- Projekty se otevírají uvnitř appky se šipkou zpět. Offline režim přes service worker (cache domov-v11).
- Štíhlý postup podle Studia: agenti tester a designér, brány u větších věcí (CLAUDE.md).

- Kontrola 13. 12. (tester 2×): opraveno LEGO (undefined, příležitosti jednotně), TV Sony, odkazy v přehledu soutěží, dotyk „Všechny“, Víc zkrácené (úlohy, rutiny a spotřeba v rozbalení, brzy výsledky 3 + další), projekty z Víc v appce, trezor bez technických údajů, seznam FlashSport skrytý. Knihy (&) a soutěže (Anička, „dnes“/„celkem“) opravily jejich relace.

## Čeká
- Od 17. 12. (fáze 4 Továrny, Vojta schválil): app/ ani server.py neměnit do odvolání. Naléhavou opravu nejdřív domluvit s Továrnou. Nový Domov (směr A, Smaragd 1.4) staví Továrna vedle ostrého.
- Od 16. 12. je Domov zakázka Továrny (velikost L, přestavba rozložení, ~/kod/tovarna/zakazky/domov/). Relace Domov dělá jen opravy dat a chyb a nové věci do existujících karet; rozložení, navigaci a strukturu obrazovek nemění.
- Majetek: hotové jako dlaždice + karta ve Víc (16. 12.); vlastní obrazovku případně řeší Továrna.
- Žargon v Rutinách a Spotřebě (Brána iMessage, Schvalovač, Sonnet/Opus): je to sbalené pro Vojtu, zatím nechávám.
- Vojta: co myslí „používaností“ na Přehledu (teď podíl na limitu Claude; možnosti: zbytek 5h a týdenního limitu, jak často se appka otevírá). Odpověď přepošle hlavní Minie.
- Duplicitní čísla LEGO a knih v kartě Čísla i v dlaždicích: nechat, nebo z karty vyhodit (Vojta).
- Noční záloha Domova do GitHubu (repo domov) po přidání deploy klíče (Vojta).

## Nápady na později (větší, přes brány)
- Ovládání domácnosti přes Home Assistant (fontánka, vysavač, hlavice, HomePod).
- Páteční košík Rohlíku v Nákupech.
- Přepínač „Jsem Vojta / Anička“ (review 11. 12., návrh B).
