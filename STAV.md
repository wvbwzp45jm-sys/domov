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

## Nový Domov A (Továrna, fáze 4 Stavba, 17. 12.)

Nový frontend podle `~/kod/tovarna/zakazky/domov/DETAIL.md` (směr A, Smaragd 1.4) je v **app-a/**. Ostrý app/ beží beze změny.
- **Náhled:** `./nasad-nahled.sh` → http://127.0.0.1:8765/projekty/tovarna/domov-nova/ (živá data). `?test=1` = zápis jen naoko a stavy `&stav=hlaska|nejhorsi|hodne|prazdny|chyba|offline|nacitani`, `&pismo=130`, `&rezim=tmavy`, `&rozpocet=679`, `&limity=1`, `&zapis=chyba` (test.js).
- **Přepnutí:** `./prepni.sh` (starý app/ do zaloha-pred-a/, app-a/ na místo app/, kontrola verze cache v18 > v17). Spouští vedoucí Továrny po B4 a B5, ne dřív.
- **server.py:** jen přidané nepovinné pole `limity` (ze stav/limity.json, jinak null). Staré klíče beze změny, ostrý Domov ověřen (200).
- **Funguje (ověřeno v prohlížeči):** všech 8 obrazovek (Přehled, Úkoly Doma/Pro Vojtu, Nákupy s hledáním, Projekty, Soutěže s listem Všechny, Majetek, Stav Minie s limity, projekt v `.ramec`), lišta / panel od 840, přepínač Doma · Pro Vojtu s pamětí, staré adresy #/… přesměrované, Zpět podle toho, odkud člověk přišel, ustupování Přehledu (krok 1, 2), stavy prázdný / načítání (kostra jen bez uložených dat) / chyba po kartách / offline, toast s Vrátit. Odškrtnutí na živých datech 1× odškrtnuto a hned vráceno (data/ukoly-vojta.md beze změny), jinak jen mock.
- **Měření:** R11 Přehled 390 × 844 dlaždice dole 665 (mez 679), 360 × 780 621 krok 1 (mez 664), 130 %: 672 krok 1 / 619 krok 2. R12: 600/700/768/839 × 8 stavů × 7 obrazovek = 224 měření, 0 prvků přes střed. prohlizec.js zelené na 390, 360, 600–839, 1024, 1280, světlý i tmavý režim. Konzole bez chyb.
- **Nefunguje / neověřeno:** service worker a offline start z cache se v náhledu nedají ověřit (SW se registruje jen v kořeni, ověří se po přepnutí); Duo a skládačka (Z2), safe area v PWA (Z3). Řádek limitů se ukáže, až bude existovat stav/limity.json (statusline).
- **Otevřené otázky:** Q1–Q3 v ROZHODNUTI.md zakázky (víceřádkový úkol, celodenní položky kalendáře, offline při ustupování).
