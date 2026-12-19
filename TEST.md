# Testy Domova

Nejnovější nahoře. Zapisuje agent tester.

## 19. 12. 2026 · Smaragd 2.4 a Plány

**Výsledek: neprošlo.** Jeden nález blokuje: klepnutí na řádek nepravidelného úkolu v Doma › Opravit odškrtlo úkol místo otevření listu. Zápis do Připomínek se tím spustil a **nebyl vrácen**. Zbytek (navigace, Stav Minie, Plány, přetékání, dotyková plocha) prošel, s kosmetickými a nejasnými nálezy.

Prostředí: ostrý server 127.0.0.1:8765, service worker 0 registrací, cache prázdná, načteno domov-v49. Viewporty 390×844, 320×640, 1280×800, světlý a tmavý režim (tmavý jen u Plánů). Snímky v screenshoty/2026-12-19-24-*.jpg. Na konci desktop.

Poznámka k prostředí (ne appka): po přechodu zpět se emulace 390 jednou sama vrátila na šířku panelu (scrollWidth 846). Po novém nastavení 390 je vše v pořádku.

### Co jsem proklikala

| # | Krok | Výsledek | Poznámka |
|---|---|---|---|
| 1 | Přehled: pořadí Dnes, Nákup, Projekty, Hry, Dílna | **prošlo** | Přesně v tomhle pořadí, jak v DOM, tak na obrazovce. |
| 1 | Karta Nákup: 2 řádky, vedou do Nákupů | **prošlo** | „Rohlík · nic objednaného“ a „Do obchodu · 58 položek“ → #nakupy. Zpět vrací na Přehled. |
| 1 | Dílna: Stav Minie, Plány, Týmy a agenti, Design systém | **prošlo** | Stav Minie: „1 upozornění · 5h 51 % · týden 87 % (stíháme)“. |
| 1 | Oranžová hláška „Minie: 1 věc potřebuje Vojtu“ | **prošlo** | Vede do #minie (Stav Minie). |
| 1 | V Projektech už není Design systém ani Týmy | **prošlo** | Knihy, Soutěže, LEGO, Rodokmen, Budovy, Všechny. |
| 2 | Stav Minie: Limity Claude, pruh týdne s čárou „čas 97 %“ | **prošlo** | „Týden 87 % · čas 97 % · stíháme“. |
| 2 | Stav Minie: pruh 5h okna | **prošlo** | „5h okno · zbývá 49 % do 16:30“. |
| 3 | Úkoly › Doma, klepnutí na TEXT opakovaného úkolu | **prošlo** | Otevřel list: „Opakuje se · odškrtni v Připomínkách“, jen Zavřít, bez zaškrtnutí. Ověřeno u Vyčistit modrý záchod a Vypračkovat pračku. |
| 3 | Zavřít a systémové Zpět u listu | **prošlo** | Zavřít zavře list, Zpět zavře list a zůstane na Úkoly. |
| 3 | Klepnutí na TEXT nepravidelného úkolu | **neprošlo, BLOKUJE** | Viz B1. |
| 4 | Plány: rozpočet týdne (pruh, čára tempa, legenda) | **prošlo** | Použito 86 %, čas 97 %, legenda Před měřením / Továrna / Rodokmen / Volno. |
| 4 | Plány: Příštích 7 dní (osa s tečkami a bloky) | **prošlo** | Osa 0–24 se správně rozloží. Viz N2. |
| 4 | Plány oblastí: Továrna → plán → ‹ | **prošlo** | Plán Továrny se otevřel. ‹ vrátil na Plány (#projekt/plany), ne na Přehled. |
| 5 | Přetékání (scrollWidth = šířka okna) | **prošlo** | 390, 320 i 1280 na Přehledu, Stavu Minie, Plánech i v iframe plánu (288 px při 320). |
| 5 | Dotykové plochy ≥ 44 px | **prošlo** | Dolní lišta, šipky, řádky, Všechny. Pod 44 px nic v hlavní části ani v iframe Plánů při 320. |
| 5 | Tmavý režim Plánů | **prošlo, s nálezem** | Kontrast OK. Pásmo týdne přetéká stejně jako ve světlém (N1). |
| 5 | Konzole | **prošlo, s poznámkou** | Žádná chyba aplikace. Stále se objevuje „An unknown error occurred when fetching the script“ (stejné jako 19. 12. dopoledne). |
| – | Spot-check /api/prehled | **prošlo** | Soutěže 550 Kč, 1 upozornění, limity a rozpočet odpovídají číslům na stránce. |

### Nálezy

**B1 · blokuje · Úkoly › Doma: klepnutí na řádek nepravidelného úkolu ho odškrtne.**
- Kroky: Úkoly › Doma, Opravit (2), klepnutí na řádek „Mikrovlnka dvere“ mimo checkbox (vpravo od textu, x 200, y 503 v 390×844). Očekáváno: otevře se list (Hotovo, Odložit, Zavřít), úkol se neodškrtne.
- Skutečně: úkol se přeškrtl, objevila se hláška „Odškrtnuto · zapíšu do Připomínek. Vrátit“ a po obnovení je pryč z otevřených. Počet zaškrtnutých checkboxů na stránce se zvýšil z 68 na 69. Opakované úkoly se při stejném klepnutí otevřou správně, takže chyba je jen u nepravidelných.
- Vrácení: Vrátit jsem klepla, ale hláška už byla průhledná (opacity 0), takže klik prošel na obsah. Úkol zůstává odškrtnutý, zápis do Připomínek je pravděpodobně ve frontě. Nic jsem dál neměnila.
- Potřeba: někdo s přístupem (Vojta nebo Anna) to ověří v Připomínkách a případně vrátí. Opravu udělat neumím a neměla jsem.
- Snímek: screenshoty/2026-12-19-24-ukoly-nepravidelny-odskrtnut-390.jpg.

**N1 · vadí · Plány (rozpočet týdne): text „Pásma týdne: domácnost 20 % · vy dva 10 % · projekty 70 %“ přetéká přes pruh 5h okna.**
- Kroky: Přehled › Dílna › Plány, scroll na Rozpočet týdne. Popisek začíná na stejné výšce jako pruh (y 599, výška 8). Ověřeno v DOM (plán je v iframe), v 390 světlém, 390 tmavém i 320.
- Očekáváno: popisek pod pruhem s mezerou.
- Snímky: screenshoty/2026-12-19-24-plany-390-pasma-prekryv.jpg, screenshoty/2026-12-19-24-plany-tmavy-390.jpg, screenshoty/2026-12-19-24-plany-320.jpg.

**N2 · kosmetika · Osa „Příštích 7 dní“: popisky hodin se při jednom načtení nakupily vlevo.**
- Kroky: první načtení Plánů na 390 světlém. Popisky 0, 6, 12 a 18 byly nad sebou u levého okraje, 24 vpravo. Při dalším načtení i na 320 jsou správně rozložené.
- Nereprodukováno. Pravděpodobně se layout dopočítal až po načtení iframe. Stojí za sledování.

**N3 · nejasné · Plány: čísla se liší mezi rozpočtem a oblastmi.**
- Rozpočet: Továrna „plán 8 %“, Rodokmen „plán 2 %“.
- Plány oblastí: Továrna „~57 % týdne“, Rodokmen „~62 % týdne“.
- Možná jde o různé veličiny (plán rozpočtu vs. skutečný čas AI). Bez popisku to ale vypadá jako rozpor. Ověřit s designem, jestli se má popsat.

**N4 · kosmetika · Přehled, Dílna na 1280: pořadí v mřížce neodpovídá DOM.**
- Vizuálně: Stav Minie | Týmy a agenti / Plány | Design systém. V DOM: Stav Minie, Plány, Týmy, Design. Tab a čtečky jdou podle DOM.
- Na 390 je vše v jednom sloupci, pořadí je v pořádku.
- Snímek: screenshoty/2026-12-19-24-prehled-390.jpg (390 bez tohoto pohledu); pro 1280 jsou zdroje v popisu.

**N5 · nejasné · konzole: „An unknown error occurred when fetching the script“.**
- Stejná hláška jako ráno. Všechny zdroje vrátily 200, pravděpodobně nástroj prohlížeče, ne appka. Neověřeno.

### Snímky

- screenshoty/2026-12-19-24-prehled-390.jpg (Přehled, 390, uprostřed scrollu)
- screenshoty/2026-12-19-24-stav-minie-390.jpg (Stav Minie, 390, limity)
- screenshoty/2026-12-19-24-stav-minie-1280.jpg (Stav Minie, 1280)
- screenshoty/2026-12-19-24-plany-390-pasma-prekryv.jpg (Plány, 390, N1)
- screenshoty/2026-12-19-24-plany-tmavy-390.jpg (Plány, tmavý, 390)
- screenshoty/2026-12-19-24-plany-320.jpg (Plány, 320)
- screenshoty/2026-12-19-24-ukoly-doma-list-opakovany-390.jpg (list opakovaného úkolu)
- screenshoty/2026-12-19-24-ukoly-nepravidelny-odskrtnut-390.jpg (B1, stav po omylu)

### Co jsem neudělala

- Neodškrtla jsem nic záměrně. Jediný zápis je B1 (omyl), nevrátila jsem ho.
- Nepřepisovala jsem data, nic neodložila, nic nepřidala. Plány oblastí jsem otevírala jen přes Plány, s ?test=1 nebo bez něj.

---

## 19. 12. 2026 · navigace a Stav Minie

**Výsledek: prošlo s nálezy.** Navigace (Zpět, lišta, list zespodu, Zavřít, klepnutí vedle, Escape) i Stav Minie fungují. Jeden nález vadí (text „v Chromu“ na Soutěžích, proti pravidlu „odeslat u počítače“). Ostatní jsou kosmetika nebo nejasné. Ověřeno na 390×844 a 1280×800, cache domov-v45, service worker odregistrován (0 registrací, cache prázdné). Nic nezaškrtnuto, nic neodesláno.

### Co jsem proklikala

| # | Krok | Výsledek | Poznámka |
|---|---|---|---|
| 1 | Přehled, odroluj na 600 px → Soutěže → šipka ‹ vlevo nahoře | **prošlo** | Zpět na #prehled, scrollY 600 zachováno, lišta svítí na Přehledu (aria-current). Ověřeno na 390 i dříve na 375. |
| 2 | Projekty → Majetek → systémové Zpět | **prošlo** | 1. Zpět: #projekty, lišta na Projektech. 2. Zpět: #prehled, po 1,5 s stabilní, žádné přeskakování tam a zpět. |
| 3 | Soutěže → list zespodu → systémové Zpět | **prošlo** | List se zavřel, #souteze zůstal. |
| 3 | Zavřít / klepnutí nad listem / Escape | **prošlo** | Všechny tři zavřou list a obrazovka zůstane. |
| 4 | Stav Minie: rutiny s posledním během | **prošlo** | Např. „dnes 11:15“, „14. 12. 4:02“, „18. 12. 22:11“. Trvalé služby (Web Dějin domu, Appka Domov, Home Assistant, Trezor) mají „běží“. |
| 4 | Nadpisy skupin | **prošlo** | „Úlohy Minie (14) · vše v pořádku“, „Rutiny Macu (13) · vše v pořádku“. |
| 4 | Karta Limity Claude | **prošlo** | „5 h zbývá 71 % (do 16:30)“, „Týden zbývá 16 %“. |
| 4 | Upozornění bez cest | **prošlo** | Na stránce není žádné „stav/“, „.txt“ ani absolutní cesta. Je tam jedno upozornění (záloha GitHub). |
| 4 | Lidské názvy rutin | **prošlo, s poznámkou** | Žádné „dejiny-web“ ani „zaloha“. Jen „Test exportu po startu“ působí jako testovací zbytek (viz N3). |
| 5 | „odeslat u počítače“ v řádcích Soutěží | **prošlo** | Tři řádky mají „odeslat u počítače“. |
| 5 | „Chrom“ nikde | **neprošlo** | Viz N1. |
| 6 | Plán Továrny (?test=1) → list úkolu → systémové Zpět | **prošlo** | List Ikona aplikace se zavřel, stránka zůstala na ?test=1. |
| 7 | Přetékání (scrollWidth = šířka okna) | **prošlo** | 390 na Přehledu, Soutěžích, Stavu Minie i Plánu. 1280 na Stavu Minie. Žádný prvek mimo okno. |
| 7 | Dotykové plochy pod 44 px | **prošlo** | Na Stavu Minie nic menšího. |
| 7 | Konzole | **prošlo, s poznámkou** | Žádná chyba v aplikaci. Na načtení se objevila hláška „An unknown error occurred when fetching the script“, ale všechny zdroje vrátily 200 (viz N4). |

### Nálezy

**N1 · vadí · Soutěže: „Chrom“ v textu.** Kroky: Přehled → Soutěže. Banner nahoře říká „k odkliknutí 6 v Chromu“. Otevřený list u Prima Vánoční cesta 20 říká „Předvyplněná karta v Chromu, zkontroluj a klikni Odeslat.“ Očekáváno: nikde „Chrom“, jen „u počítače“ (jak je v řádcích). Skutečně: „Chromu“ ve dvou místech. Snímek: screenshoty/2026-12-19-nav-souteze-chrom-390.jpg.

**N2 · nejasné · Plán Továrny: klepnutí na řádek „Redesign listů“ v Teď běží list neotevřelo.** Kroky: ?test=1 → klepnutí na úkol v sekci Teď běží (y 224). Skutečně: nic. Řádek „Ikona aplikace“ v Dnes a v noci list otevřel. Možná úmysl (běžící úkol nejde otevřít), ověřit s designem.

**N3 · kosmetika · Stav Minie: „Test exportu po startu“ v Rutinách Macu.** Název působí jako testovací zbytek. Má se schovat, nebo přejmenovat, pokud je to stále rutina.

**N4 · nejasné · konzole: „An unknown error occurred when fetching the script“.** Objevilo se u načtení a při přechodu. Všechny zdroje (app.js, app.css, tokeny, komponenty, /api/prehled) vrátily 200. Pravděpodobně nástroj prohlížeče, ne appka. Neověřeno.

**N5 · nejasné · přímé otevření #minie.** Jednou jsem z Plán Továrny navigovala na http://127.0.0.1:8765/#minie a skončila jsem na Přehledu. Při dalším načtení už se Stav Minie otevřel správně. Nereprodukováno, ale stojí za sledování.

**N6 · kosmetika · „Přehled úloh pro Domov“ ukazuje „právě běží“ místo posledního běhu.** Je to rutina co 3 hodiny. Pokud v tu chvíli opravdu běžela, je to v pořádku. Jinak ji lze poslat na poslední běh.

### Snímky

- screenshoty/2026-12-19-nav-souteze-chrom-390.jpg (Soutěže, list s „v Chromu“, 390)
- screenshoty/2026-12-19-nav-stav-minie-390.jpg (Stav Minie, 390, rutiny rozbalené)
- screenshoty/2026-12-19-nav-stav-minie-1280.jpg (Stav Minie, 1280)

### Poznámky k testu

- Omylem jsem jednou klepla na řádek ShowTime v Soutěžích. Otevřel se list a zavřela jsem ho tlačítkem Zavřít, bez zaškrtnutí. Nic se nezměnilo.
- Viewport jsem nastavila na 390×844 (ne 375×812 jako první). Kroky 1–2 jsem proklikala na obou šířkách.
- Na konci je zpět desktop.

---

## 19. 12. 2026 · Plán Továrny v2 (390×844 a 320×640, světlý i tmavý režim)

**Výsledek: prošlo s nálezy.** Všechny klepací ovládání (list, volby času, Den a Hodina, Uložit, Bez času, Zavřít, Zpět v toastu, Escape, klepnutí vedle) fungují na ?test=1. Žádný nález nebrání použití. Nic nepřetéká (scrollWidth = šířka okna ve 390 i 320), dotykové plochy jsou ≥ 44 px, nejmenší text 14 px. Testovala jsem jen `http://127.0.0.1:8765/projekty/tovarna-plan/?test=1`, skutečný plán jsem neotevřela.

### Co jsem proklikala

| # | Krok | Výsledek | Poznámka |
|---|---|---|---|
| 1 | Oddíly na stránce | **prošlo, s odchylkou** | Teď běží · 1, Dnes a v noci · 3, Další dny · 5 (řazeno podle času), Bez času · 8 (podfáze Další, Před vydáním, Po vydání), Čeká na tebe · 2, Pro Vojtu, Hotovo · 11 (sbalené). Sekce „Na řadě“ na stránce není, viz N1. |
| 1 | Řádek: název, kdo, vpravo čas a štítek | **prošlo** | např. „18:07 / dnes“, „8:00 / zítra“, „bez času“, „čeká na tebe“, „běží“, „hotovo“ |
| 2 | Klepnutí na řádek otevře list zespodu | **prošlo** | u úkolu s časem: Teď, V noci, Zítra ráno, Příští týden s časem pod nimi, Den a Hodina (česky: „dnes 19. 12.“, „zítra 20. 12.“), Uložit, Bez času, Zavřít |
| 2 | Úkol bez času | **prošlo** | list ukáže „Teď: bez času, podle pořadí“, tlačítko Bez času chybí (správně) |
| 3 | V noci | **prošlo** | list se zavřel, úkol přeskočil do Dnes a v noci na 1:00 zítra. Toast: „Test · List zespodu jde vždy skrýt… : zítra v 1:00“ a Zpět. Zpět vrátil 18:07 dnes a původní pořadí. |
| 4 | Jiný den a hodina + Uložit | **prošlo** | Prémiové oblohy: „zítra 20. 12.“ a „8:00“ uloženo, přesunulo se do Další dny (zítra 8:00), u řádku „nastavil Vojta“ |
| 4 | Bez času | **prošlo** | Dalekohled přesunut do Bez času (Dnes a v noci 3 → 1, Bez času 8 → 9) |
| 5 | Klepnutí vedle listu zavře list | **prošlo** | klepnutí nad listem (200, 40) |
| 5 | Escape zavře list | **prošlo** | po zavření fokus zůstane na řádku |
| 6 | Běží (Kvíz při návratu) nejde otevřít | **prošlo** | po klepnutí se list neotevřel |
| 6 | Hotovo (sbalené, po rozbalení 11 řádků) nejde otevřít | **prošlo** | klepnutí na „Oprava: spojit jde…“ list neotevřelo |
| 7 | Šířka 390 a 320 | **prošlo** | scrollWidth 390 / 320, žádný prvek mimo okno, sheet ve 320 × 640 se vejde bez svislého posunu (Zavřít na 572 px výšky, 44 px) |
| 7 | Dotykové plochy | **prošlo** | všechna tlačítka a pole ≥ 44 px (volby 60 px, Uložit 44, Den a Hodina 46) |
| 7 | Světlý a tmavý režim | **prošlo** | seznam i list čitelné, karty a tlačítka v pořádku, žádný přetok |

### Nálezy

- **N1 (vadí, ověřit proti zadání):** Na stránce chybí sekce **„Na řadě“**, která je ve struktuře v zadání. Místo ní jsou Dnes a v noci a Další dny. Pokud je „Na řadě“ záměr, chybí. Pokud ne, je zadání v nesouladu s appkou.
- **N2 (vadí):** U úkolu bez času se list předvyplní na „zítra 20. 12.“ a „1:00“. Když klepneš na Uložit bez úpravy, úkol se naplánuje na zítra v 1:00, aniž by to uživatel viděl. Doporučuju předvyplnit podle „Teď“ nebo nechat Uložit neaktivní, dokud se nezvolí den.
- **N3 (kosmetika):** Toast po volbě času při 320 px přikryje kus seznamu (přes řádky Dalekohled a Prémiové). Ve 390 px je to menší. Toast nepřekrývá otevřený list, protože ten se zavře dřív.
- **Poznámka (není chyba):** Testovací změny se po obnovení stránky vrátí, protože ?test=1 nic neukládá. Zpět v toastu funguje hned po změně.

### Snímky

- `/Users/hub/kod/domov/screenshoty/2026-12-19-plan-v2-390-svetly.jpg` (390×844, světlý, seznam)
- `/Users/hub/kod/domov/screenshoty/2026-12-19-plan-v2-390-sheet-svetly.jpg` (390×844, list se čtyřmi volbami)
- `/Users/hub/kod/domov/screenshoty/2026-12-19-plan-v2-320-sheet.jpg` (320×640, list)

Tmavý režim jsem prošla (seznam a list) a snímek nechala v chatu, ne v souboru.

---

## 2026-12-19 · Týmy a agenti, Plán Továrny (390×844, světlý i tmavý režim)

**Výsledek: prošlo s jedním bodem k rozhodnutí.** Plán v testovacím režimu (?test=1) funguje a mobilní rozložení je v pořádku. Otevřená otázka je, jestli má appka ve Projektech otevírat živý plán s tlačítky, která zapisují.

### Co jsem proklikal

| # | Krok | Výsledek | Poznámka |
|---|---|---|---|
| 1 | Přehled: karta „Týmy a agenti“ s popisem „továrny a jejich agenti“ | **prošlo** | odkaz #projekt/tymy |
| 1 | Klepnutí otevře diagram v rámečku s nadpisem „Týmy a agenti“ | **prošlo** | iframe „Týmy a agenti“ 358×700, uvnitř 4 týmy · 20 agentů · popisy z 18. 12. 2026, bez přetoku |
| 1 | Šipka Zpět v hlavičce vrátí na Přehled | **prošlo** | hash #prehled |
| 2 | Projekty: řádky „Týmy a agenti“ a „Plán Továrny“ | **prošlo** | obě existují, 48 px výška |
| 2 | „Plán Továrny“ se otevře v rámečku s nadpisem „Plán Továrny“ | **prošlo** | iframe „Plán Továrny“ 358×700 (viz N1) |
| 3 | Plán s ?test=1: podnadpis „test, nic se neuloží“ | **prošlo** | „20 položek jde přeplánovat · Továrna kontroluje plán každých 10 minut · test, nic se neuloží“ |
| 3 | Sekce podle fází | **prošlo** | Pro Vojtu, Teď · 4, Další · 10, Před vydáním · 4, Po vydání · 3, Hotovo · 9 (sbalené) |
| 3 | „v plánu“ a „čeká na Vojtu“ mají Kdy to udělat, Teď, Zrušit čas | **prošlo** | 20 položek s ovládáním, tlačítka 44 px, pole 48 px |
| 3 | „běží“ a „hotovo“ bez ovládání | **prošlo** | „Oprava: spojit jde…“ (běží) má jen čas, bez tlačítek; Hotovo je sbalené a bez tlačítek |
| 3 | Teď u položky „List zespodu…“ | **prošlo** | toast „Test: Naplánováno na so 19. 12. v 11:23“ |
| 3 | Zrušit čas u téže položky | **prošlo** | toast „Test: Čas zrušen, jde podle pořadí“, čas zmizí |
| 3 | Změna data v poli na 20. 12. 2026 1:00 | **prošlo** | toast „Test: Naplánováno na ne 20. 12. v 1:00“, čas u položky „ne 20. 12. v 1:00“ |
| 3 | Šířka | **prošlo** | scrollWidth 390, žádný prvek mimo šířku, žádné tlačítko ani pole pod 44 px, nejmenší písmo 14 px |
| 4 | Světlý a tmavý režim | **prošlo** | čitelné, bez přetoku, karty i tlačítka v pořádku |

Všechny změny proběhly jen v ?test=1. Skutečný plán jsem nezapisoval.

### Nálezy

- **N1 (vadí, k rozhodnutí Vojty):** Projekty › Plán Továrny otevře iframe se živým plánem `/projekty/tovarna-plan/` bez ?test=1. Ve výchozím stavu v něm jsou skutečná tlačítka Teď a Zrušit čas a pole Kdy to udělat, takže obyčejné klepnutí změní skutečný plán. Při testu jsem ten iframe omylem načetla jednou (jen načtení, nic jsem v něm nekliknula) a hned jsem přešla na ?test=1. Pokud to není záměr, je to blokující. Pokud záměr je, zapsat do testovacího postupu, že plán se ověřuje jen přes ?test=1.
- **N2 (kosmetika, jen test režim):** po změně data v testu se u položky objeví „nastavil Vojta“. Test tak předstírá, že to udělal Vojta.
- **N3 (k ověření):** „Placený Apple Developer účet (týden 2)“ je v sekci Pro Vojtu a zároveň „Placený Apple Developer účet → TestFlight a nákupy v aplikaci“ je čeká na Vojtu. Z výstupu nejde poznat, jestli jsou to dvě různé položky.
- **N4 (zadání testu, ne appka):** v zadání testu je příklad „so 20. 12. v 1:00“. Datum 20. 12. 2026 je neděle, appka správně píše „ne 20. 12. v 1:00“.

### Snímky

- screenshoty/2026-12-19-tymy-a-agenti-diagram-390.jpg
- screenshoty/2026-12-19-plan-test-svetly-390.jpg
- screenshoty/2026-12-19-plan-test-tmavy-390.jpg

## 2026-12-13 · Ověření oprav (375×812, světlý režim, tmavý u Přehledu a Víc)

**Výsledek: neprošlo pro nasazení.** Opravy z minulého testu jsou kromě jedné hotové. Zůstává blokující bod 1 (Víc › Pro Vojtu s příkazy a účty) a jeden nový vadí (undefined v patičce LEGO hlídače). Ostrý server 127.0.0.1:8765, service worker 0, cache 0 před testem. Odškrtnutí nebylo provedeno.

Pozn. k postupu: první průchod Víc běžel na app.js z paměti prohlížeče (před opravou „Brzy výsledky“). Po reloadu jsem všechno ověřil znovu na aktuální verzi.

### Opravy z minulého testu

| # | Oprava | Výsledek | Poznámka |
|---|---|---|---|
| 1 | LEGO hlídač (projekt): žádné „(undefined)“ u setů | **prošlo** | v kartách ani jednou; zbývá v patičce, viz nález N2 |
| 2 | Nákupy › LEGO na Bazoši: čísla shodná s Přehledem a hlídačem | **prošlo** | 0 příležitostí, 4 se ziskem, 1 000 prohledáno = /api/prehled lego.stats (deals 0, profitable 4, active 1000); Přehled 0; hlídač 0 |
| 3 | „Data z 10. 12.“ bez dvojité tečky | **prošlo** | „Data z 10. 12. Příležitost je inzerát…“ |
| 4 | Nákupy › LEGO › Celý přehled otevírá projekt v appce | **prošlo** | href /projekty/lego-hlidac/ se otevře jako #/p/projekty/lego-hlidac/ v rámci appky, šipka Zpět vrací |
| 5 | Nákupy › TV Sony: „Bravia 7 2024 bez nabídek“ | **prošlo** | řádek je čistý, bez slepené ceny |
| 6 | Dnes › Soutěže › Celý přehled: holé URL jsou odkazy | **prošlo** | cnn.iprima.cz, uniqa.cz, chrudimka.cz jsou odkazy, text = doména |
| 7 | Dnes: „Všechny (14)“ má dotykovou plochu 44 px | **prošlo** | změřeno 44 × 95 px |
| 8 | Domácnost: seznam FlashSport je skrytý | **prošlo** | v „Další seznamy“ zůstává jen Couple goals 2022 |
| 9 | Víc: Úlohy, rutiny a spotřeba v rozbalení (nahoře Stav) | **neprošlo** | rozbalení funguje a Stav zůstává nahoře, ale sekce „Pro Vojtu“ s příkazy a účty zůstává otevřená nad rozbalením, viz bod B1 |
| 10 | Přehled › Celá spotřeba otevře a sjede na spotřebu | **prošlo** | #/vic, rozbalení se otevře, spotřeba je na horním okraji (top 0) |
| 11 | Víc: Brzy výsledky = první 3 + „Další (N)“ | **prošlo** | po reloadu: 3 položky a „Další (2)“, po rozbalení 2 položky |
| 12 | Víc › Projekty se otevírají v appce | **prošlo** | ověřeno u LEGO hlídače (#/p/projekty/lego-hlidac/); Rodokmen a Knižní nákupy nekliknuty, jen zkontrolován iframe |
| 13 | Rutiny: trezor bez technických údajů | **prošlo** | „Trezor (lokální model) · stále běží · Odpovídá.“ |

Navíc prošlo (nebylo v seznamu): Knižní nákupy › „2011 Svojtka & Co.“ (bylo „&amp;“), Dnes a Víc: „Anička 0“ (dřív Anna / Anička).

### Regrese (375×812)

- Šířka: scrollWidth = 375 na Přehledu, Nákupech, Dnes, Domácnosti a Víc. Uvnitř iframe LEGO, Rodokmen a Knižní nákupy je 351 = 351, bez přetoku.
- undefined, NaN, null: nenalezeno v Přehledu, Nákupech, Dnes, Domácnosti a Víc. V LEGO iframe zůstává N2.
- Karty s chybou: žádné.
- Tmavý režim (Přehled, Víc): vzhled v pořádku, čitelné, bez přetoku.
- Šipka Zpět z projektu vrací na obrazovku, odkud jsem tam přišla (Víc nebo Přehled).

### Nové nálezy podle závažnosti

**Blokuje**

- **B1. Víc › „Pro Vojtu“ (nad rozbalením, viditelné bez klepnutí).** Pořád obsahuje `sudo cat ~hub/minie/sprava/hlidac-rohlik.sh` a `sudo bash ~hub/minie/sprava/hlidac-rohlik.sh`, cesty `~/minie/.claude/settings.local.json`, účet správce, „Záloha Domova: vytvořit klíč domov_github… wvbwzp45jm-sys/domov“. Stejné je v rozbaleném „Hotovo: 15“ (Mac 100.71.171.78, text „…do "permissions" → "allow" přidej:“ končí dvojtečkou bez obsahu, „Vysunout disk „UTM““). Kroky: otevři Víc, bez klepnutí jsou vidět. Očekáváno: technické úkoly jsou ve Vojtově účtu nebo v relaci Minie, nebo se v Domově neukazují. Rozhodne Vojta. Snímek: screenshoty/oprava-2026-12-13-vic-pro-vojtu.jpg

**Vadí**

- **N2. LEGO hlídač (projekt, iframe) › patička metodiky.** „Rozprodej: figurky podle Aukra × 0,85 + dílky na váhu po undefined Kč.“ a „Cenová databáze: 640 setů (723 cen), undefined figurek (undefined cen).“ Kroky: LEGO hlídač, sjet dolů. Očekáváno: čísla nebo text bez undefined. Zdroj: data hlídače (pole figurek a cen). Snímek: screenshoty/oprava-2026-12-13-lego-hlidac.jpg
- **N3. Víc › Hotovo (rozbalené), položka „Tailscale: Domov na minie.tail697977.ts.net…“.** Odkaz má na konci čárku: `https://minie.tail697977.ts.net,`. Kroky: Víc → Hotovo → odkaz. Očekáváno: `https://minie.tail697977.ts.net`.
- **N4 (otevřené z minulého testu, nebylo v seznamu oprav).** Dnes › Čeká na tebe: „Vysavač Xiaomi do Home Assistantu: nainstalovaná oficiální integrace Xiaomi Home (v0.5.0)…“ a „poslat přes HomeKit Bridge do Domácnosti“. Dnes › Soutěže: „Karta je v Chromu“, „Nových v trackeru: 6“, „k odkliknutí 1 v Chromu“.
- **N5 (otevřené).** Víc › Spotřeba: „Sonnet“, „Opus“, „Podíl na využití limitu“, „Nejnáročnější relace“ bez legendy u grafu. Víc › Rutiny: „Brána iMessage“, „Schvalovač rutin“, „Strážce (hlídá aplikace)“, „Test exportu po startu“, „zaloha“, „Ranní souhrn“ dvakrát (po–pá a so, ne), interní poznámka „Domácí souhrn odešel do skupiny Doma už v 8:30, znovu jsem ho neposílala.“
- **N6 (otevřené, dotyk).** Nákupy › LEGO: chipy „Příležitosti“ a „Vše se ziskem“ jsou 31 px vysoké. Hlídač (iframe): „Jen nové“ a „Skrýt bez figurek“ 34 px, „Největší zisk“ 35 px.
- **N7 (otevřené).** Přehled › Čísla: „Kdo nejvíc čerpá limit“, „Podíl na limitu Claude“, „Minie (hlavní)“ je pro rodinu žargon.

**Kosmetika**

- Domácnost › Opravit: „Mikrovlnka dvere“ (dveře).
- Víc › Pro Vojtu: nadpis „2. U MACU – ZÁKLAD DOMÁCNOSTI (V TOMHLE POŘADÍ)“ velkými písmeny.
- Nákupy › Knižní nákupy: „Zisk odhad“ (lépe „Odhad zisku“).

### Snímky

- screenshoty/oprava-2026-12-13-lego-hlidac.jpg (světlý, LEGO hlídač, horní část)
- screenshoty/oprava-2026-12-13-vic-souteze.jpg (světlý, Víc, Soutěže a Projekty)
- screenshoty/oprava-2026-12-13-vic-pro-vojtu.jpg (světlý, Víc, Pro Vojtu nahoře s bodem B1)

Prohlížeč vrácen na desktop, světlý režim.

## 2026-12-13 · Kompletní kontrola všech sekcí (375×812, světlý a tmavý režim)

**Výsledek: neprošlo pro nasazení.** Žádný rozbitý odkaz ani pád, šířka v pořádku (scrollWidth = 375 všude, včetně iframe projektů), ale: (1) Víc ukazuje do rodinné appky interní úkoly s terminálovými příkazy, cestami a účty; (2) LEGO hlídač ukazuje „(undefined)“ v každé kartě; (3) čísla příležitostí LEGO se na Nákupech liší od Přehledu. Ostrý server 127.0.0.1:8765, service worker 0, cache 0. Odškrtnutí nebylo provedeno.

Závažnost: **blokuje** = nelze pustit k Vojtovi a Aničce; **vadí** = chyba nebo zmatek v textu či datech; **kosmetika** = vzhled a psaní.

### Blokuje

1. **Víc › „Pro Vojtu“ a „Hotovo: 15“ (rozbalený seznam).** Úkoly s příkazy a cestami do rodinné appky: `sudo cat ~hub/minie/sprava/hlidac-rohlik.sh`, „V Terminálu otevři ~/minie/.claude/settings.local.json a do "permissions" → "allow" přidej:“ (text končí dvojtečkou bez obsahu), „Mac 100.71.171.78“, „minie.tail697977.ts.net“, účty „vojtech.bruk“ a „naoko.bruk“, „Vysunout disk „UTM“ ve Finderu“, „Režim auto“. Zdroj: /api/prehled, klíč `ukoly_vojta` (položky s `kde: "Mac"` a `kde: "v účtu správce"`).
   - Kroky: otevři Víc, rozbal „Hotovo: 15“ a v sekci „Pro Vojtu“ najdeš tyto položky. Ověř v /api/prehled `ukoly_vojta`.
   - Očekáváno: technické a správcovské úkoly jen ve Vojtově účtu nebo v relaci Minie, nebo aspoň bez příkazů a účtů. Rozhodne Vojta.

### Vadí

2. **LEGO hlídač (projekt, iframe) › každá karta.** Pod kódem setu se objevuje „(undefined)“ (např. „40801 (undefined)“, „10352 (undefined)“, „10316 (undefined)“). Kroky: Přehled → dlaždice LEGO hlídač → karty s „Stranger Things“, „Lego 40801“, „Krusty Burger“, „Roklinka“. Očekáváno: název nebo nic. Zdroj: chybí pole v datech hlídače (`lego` v /api/prehled).
3. **Nákupy › LEGO na Bazoši.** Karta ukazuje „2 výhodných“, zatímco Přehled, dlaždice LEGO hlídač a stránka projektu ukazují „0 příležitostí“ (/api/prehled `lego.stats.deals` = 0). Nález z minulého testu (sjednoceno na stats.deals) platí jen pro Přehled a kartu Čísla. Opravit zdroj karty na Nákupech.
4. **Nákupy › TV Sony (Bravia) › řádek „Bravia 7 202 Kč4 bez nabídek“.** Chybí oddělovač, cena a počet se slepily do jedné položky, v textu zůstává nesmysl. Kroky: Nákupy → TV Sony → rozbalit. Očekáváno: „Bravia 7 — 4 bez nabídek“ nebo cena s nabídkou. Zdroj: data o TV.
5. **Nákupy › TV Sony › „Data z 10. 12..“** dvojitá tečka (kosmetika, ale v datovém řádku).
6. **Knižní nákupy (iframe) › první karta „Václav Radimský“.** Vidíš doslovný text „2011 Svojtka & Co.“. Má být „&“. Chyba v escapování dat o nakladateli.
7. **Domácnost › Další seznamy › „FlashSport“ (položka „Marketing give info about meeting with mart“).** Anglická položka, která vypadá na Vojtovu práci. Pravidlo 5 (Vojtova práce do skupiny ne). Ověřit s Vojtou, jestli patří do Domova. Stejné: „Couple goals 2022“ (anglický název, obsah v pořádku).
8. **Víc › „Rutiny na Macu“ a „Úlohy Minie“.** Technické názvy do rodinné appky: „Brána iMessage“, „Schvalovač rutin“, „Strážce (hlídá aplikace)“, „Test exportu po startu“, „zaloha“, „Trezor (lokální model)“, „Přihlásit Aničku do soutěží“ jednorázově. Interní poznámka „Domácí souhrn odešel do skupiny Doma už v 8:30, znovu jsem ho neposílala.“ Sekce i „Ranní souhrn“ dvakrát (po–pá a so, ne). Kroky: Víc → Rutiny. Očekáváno: srozumitelné názvy („Ranní souhrn“, „Soutěže“, „Rodokmen“) a interní poznámky pryč.
9. **Víc › Spotřeba Minie.** „Sonnet“, „Opus“, „Podíl na využití limitu“, „Nejnáročnější relace“ a stacked sloupcový graf bez legendy (nejde zjistit, která barva je která). Žargon, pro rodinu nesrozumitelné.
10. **Víc › „Pro Vojtu“ › položka „Hlasové ovládání doma“.** Zalomená cesta „projekty/homeassistant/HLAS.m / d“ (cesta k souboru v UI).
11. **Dnes › Čeká na tebe.** Žargon: „Vysavač Xiaomi do Home Assistantu: nainstalovaná oficiální integrace Xiaomi Home (v0.5.0)…“, „poslat přes HomeKit Bridge do Domácnosti“. Kroky: Dnes → první tři položky. Očekáváno: „Vysavač: přihlášení se nepovedlo, Minie to zkusí znovu“.
12. **Dnes › Soutěže › „Celý přehled“ (rozbaleno).** Jeden obří blok textu: „Karta je v Chromu“, „Nových v trackeru: 6“, „Kontrola karet“, „Výsledky: 1 soutěž automaticky“. Holé URL (cnn.iprima.cz, uniqa.cz, chrudimka.cz) nejsou klikací. Kroky: Dnes → Soutěže → „Celý přehled“. Očekáváno: odkazy klikací, méně žargonu („tracker“, „Chrome“).
13. **Dotyk: malé cíle (pod 44 px).** Dnes › „Všechny (13)“ 83×15 px. Rodokmen (iframe) › zoom + a − 30×30 px. LEGO hlídač (iframe) › filtry „Příležitosti“ a „Vše se ziskem“ 31 px výšky, „Jen nové“ a „Skrýt bez figurek“ 34 px. Checkboxy úkolů 22×22 px (ale label kolem nich je 76 px, takže v pořádku). Kroky: změř přes read_page/javascript.
14. **Přehled › dlaždice a karta Čísla.** „Podíl na limitu Claude“, „Kdo nejvíc čerpá limit“, „Minie (hlavní)“. Limit a model jsou pro rodinu zbytečný žargon.
15. **Dnes › Soutěže › Statistiky a Víc › Soutěže.** Nesoulad: Dnes „přihlášeno 11 (Vojta 11, Anna 0)“, Víc „Anička 83 · výher 0“. Jiné jméno (Anna/Anička) a jiná metrika. Ověřit a sjednotit jméno. Dnes také „k odkliknutí 1 v Chromu“ (žargon) a „výhry 0“ proti „výher 2“ ve Víc (ověřit, jestli jiné období).
16. **Víc › délka.** 7,7 obrazovek (6 281 px). Nejdelší: Knižní nákupy 8,9 obrazovek (7 225 px), Nákupy s rozbaleným „Bez termínu (54)“ asi 3 obrazovky, Víc › Rutiny 2 obrazovky, Soutěže 1,3, Spotřeba 1,3. Doporučení: skládat do dalších karet nebo v Víc sbalit Rutiny a Spotřebu.
17. **Konzole.** Osmkrát „An unknown error occurred when fetching the script“ (stejně jako minule, všechny soubory appky vracejí 200, zdroj v prohlížeči). Nepotvrzeno, ověřit na telefonu.

### Kosmetika

18. Nákupy › LEGO › „Data z 10. 12..“ (dvojitá tečka).
19. Nákupy › seznam „Bez termínu (54)“: „Fotky - fotokniha z japonska“ bez diakritiky, „DJ“ bez kontextu. Domácnost › Opravit: „Mikrovlnka dvere“ (dveře).
20. Domácnost › Koťata › „Koťata › Naoko očkování 24.11.2028“ s datem 20. 10. 2028 vpravo. Datum v názvu nesedí s datem vpravo. Ověřit.
21. Víc › Pro Vojtu › nadpis „2. U MACU – ZÁKLAD DOMÁCNOSTI (V TOMHLE POŘADÍ)“: velká písmena, „MACU“ technicky.
22. Víc › Rutiny › „každou hodinu v :20“ se zalomí na „-20“.
23. Knižní nákupy › „Zisk odhad“ (lepší „Odhad zisku“). Chipy filtrů (Vše, Nalezeno, Poptáno…) jsou ve vodorovném posuvu bez náznaku, že jde posunout.
24. Dnes › Soutěže › „Statistiky“ je odkaz oddělený od textu statistik, text se láme pod ním.
25. Toast „Aktualizováno 14:51“ se po Obnovit překrývá s dlaždicí Rodokmen (krátce).
26. Prázdný iframe (src="") na stránkách Přehled a Nákupy: ověřit, jestli je potřeba.
27. Odkaz „Všechny (13)“ na Dnes má výšku 15 px (viz bod 13).

### Co prošlo

- Šířka: scrollWidth = 375 na všech obrazovkách a v projektech (outer). Uvnitř iframe Rodokmen i Knižní nákupy scrollWidth = clientWidth = 351, žádný přetok.
- Undefined, NaN, null, ISO data (2026-12-13 apod.) v textu sekcí Přehled, Dnes, Nákupy, Domácnost a Víc: nenalezeno. ISO data nejsou ani v projektech. Jediný výskyt je „(undefined)“ v LEGO hlídači (bod 2).
- Angličtina v UI: jen položky z dat (bod 7). Rozhraní je česky.
- Přehled: čísla odpovídají /api/prehled (Úkoly 13, Soutěže 161 hráno / 110 na los, Knihy 13, LEGO 0, výhry 2, úspěšnost 3,9 %, 550 Kč). Knihy 13 nalezeno odpovídá stránce projektu.
- Dnes: „Všechny (13)“ vede na #/vic, Statistiky na #/vic. Rozbalovačka „Celý přehled“ se otevře i zavře. Checkboxy existují (neklikáno).
- Nákupy: „Bez termínu (54)“ se rozbalí (klikem). Odkazy na Bazoš a Aukro jsou https (nevstupováno, jen URL): deti.bazos.cz/inzerat/…, aukro.cz/…, knihobot.cz/g/….
- Domácnost: počet 24 a 5 po termínu sedí na seznamu (5 červených). „Další seznamy“ (Couple goals, FlashSport) se rozbalí.
- Víc: „Hotovo“ se rozbalí. Checkboxy existují (28), neklikáno.
- Projekty v rámečku: Rodokmen (iframe, /projekty/rodokmen/): všech 13 podstránek vrací 200 (rody, mapa, vejíř, předci, zápisy, hledat, hledáme, zajímavosti, rod/brukove, rod/vardasove). LEGO hlídač (/projekty/lego-hlidac/): 200. Knižní nákupy (/projekty/knizni-nakupy/): 200.
- Zpět v projektu (šipka vlevo nahoře) vrací na #/prehled. Browser history vrací správně (nakupy → dnes → prehled → vic).
- Tlačítko Obnovit (v hlavičce): načte znovu, čas „aktualizováno“ se změní (14:47 → 14:51).
- Tmavý režim (Přehled, Víc): kontrast textu vs pozadí (výpočet WCAG) nad 4,5 : 1 u všech textových uzlů, 0 výjimek. Snímek v pořádku.

### Snímky

- screenshoty/kontrola-2026-12-13-prehled.jpg (světlý, Přehled)
- screenshoty/kontrola-2026-12-13-dnes.jpg (světlý, Dnes)
- screenshoty/kontrola-2026-12-13-nakupy.jpg (světlý, Nákupy)
- screenshoty/kontrola-2026-12-13-domacnost.jpg (světlý, Domácnost)
- screenshoty/kontrola-2026-12-13-vic.jpg (světlý, Víc)
- screenshoty/kontrola-2026-12-13-rodokmen.jpg (světlý, projekt Rodokmen)
- screenshoty/kontrola-2026-12-13-lego-hlidac.jpg (světlý, projekt LEGO hlídač)
- screenshoty/kontrola-2026-12-13-knizni-nakupy.jpg (světlý, projekt Knižní nákupy)
- screenshoty/kontrola-2026-12-13-prehled-tmavy.jpg (tmavý, Přehled)
- screenshoty/kontrola-2026-12-13-vic-tmavy.jpg (tmavý, Víc)

Pozn.: sekce LEGO a Knižní nákupy na Nákupech a v projektech je snímaná jen světle. Tmavý režim je u dvou obrazovek.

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
