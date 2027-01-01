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
- Nový Domov A je ostrý (5d5af2f, 17. 12.), zákaz úprav app/ skončil. Pět schválených featur (FEATURY.md) staví Továrna, Domov do nich nezasahuje.
- Od 16. 12. je Domov zakázka Továrny (velikost L, přestavba rozložení, ~/kod/tovarna/zakazky/domov/). Relace Domov dělá jen opravy dat a chyb a nové věci do existujících karet; rozložení, navigaci a strukturu obrazovek nemění.
- Majetek: hotové jako dlaždice + karta ve Víc (16. 12.); vlastní obrazovku případně řeší Továrna.
- Žargon v Rutinách a Spotřebě (Brána iMessage, Schvalovač, Sonnet/Opus): je to sbalené pro Vojtu, zatím nechávám.
- Vojta: co myslí „používaností“ na Přehledu (teď podíl na limitu Claude; možnosti: zbytek 5h a týdenního limitu, jak často se appka otevírá). Odpověď přepošle hlavní Minie.
- Duplicitní čísla LEGO a knih v kartě Čísla i v dlaždicích: nechat, nebo z karty vyhodit (Vojta).
- Noční záloha Domova do GitHubu (repo domov) po přidání deploy klíče (Vojta).

## Nápady na později (větší, přes brány)
- Ovládání domácnosti přes Home Assistant (fontánka, vysavač, hlavice, HomePod).
- Páteční košík Rohlíku v Nákupech.

## Nový Domov A (Továrna, fáze 4 Stavba, 17. 12.)

Nový frontend podle `~/kod/tovarna/zakazky/domov/DETAIL.md` (směr A, Smaragd 1.4) je v **app-a/**. Ostrý app/ beží beze změny.
- **Náhled:** `./nasad-nahled.sh` → http://127.0.0.1:8765/projekty/tovarna/domov-nova/ (živá data). `?test=1` = zápis jen naoko a stavy `&stav=hlaska|nejhorsi|hodne|prazdny|chyba|offline|nacitani`, `&pismo=130`, `&rezim=tmavy`, `&rozpocet=679`, `&limity=1`, `&zapis=chyba` (test.js).
- **Přepnutí:** `./prepni.sh` (starý app/ do zaloha-pred-a/, app-a/ na místo app/, kontrola verze cache v18 > v17). Spouští vedoucí Továrny po B4 a B5, ne dřív.
- **server.py:** jen přidané nepovinné pole `limity` (ze stav/limity.json, jinak null). Staré klíče beze změny, ostrý Domov ověřen (200).
- **Funguje (ověřeno v prohlížeči):** všech 8 obrazovek (Přehled, Úkoly Doma/Pro Vojtu, Nákupy s hledáním, Projekty, Soutěže s listem Všechny, Majetek, Stav Minie s limity, projekt v `.ramec`), lišta / panel od 840, přepínač Doma · Pro Vojtu s pamětí, staré adresy #/… přesměrované, Zpět podle toho, odkud člověk přišel, ustupování Přehledu (krok 1, 2), stavy prázdný / načítání (kostra jen bez uložených dat) / chyba po kartách / offline, toast s Vrátit. Odškrtnutí na živých datech 1× odškrtnuto a hned vráceno (data/ukoly-vojta.md beze změny), jinak jen mock.
- **Měření:** R11 Přehled 390 × 844 dlaždice dole 665 (mez 679), 360 × 780 621 krok 1 (mez 664), 130 %: 672 krok 1 / 619 krok 2. R12: 600/700/768/839 × 8 stavů × 7 obrazovek = 224 měření, 0 prvků přes střed. prohlizec.js zelené na 390, 360, 600–839, 1024, 1280, světlý i tmavý režim. Konzole bez chyb.
- **Nefunguje / neověřeno:** service worker a offline start z cache se v náhledu nedají ověřit (SW se registruje jen v kořeni, ověří se po přepnutí); Duo a skládačka (Z2), safe area v PWA (Z3). Řádek limitů se ukáže, až bude existovat stav/limity.json (statusline).
- **Otevřené otázky:** Q1–Q3 v ROZHODNUTI.md zakázky (víceřádkový úkol, celodenní položky kalendáře, offline při ustupování).

## Featura 1: odškrtnout domácí práci (Továrna, 17. 12.)

Podle `~/kod/tovarna/zakazky/domov/FEATURY.md` oddíl 1. Commity: Domov 847fbdd, Minie 20793db (rutina) a f72358e (žádost).
- **server.py (jen přidáno):** `POST /api/pripominka` (Domácí práce, Opravit, Nákupy; Origin + JSON jako /api/ukol; id z stav/pripominky.json; text ≤ 200 bez nového řádku) → `~/minie/data/pripominky-fronta.jsonl` pod zámkem, `?test=1` jen ověří. `/api/prehled` navíc `pripominky_cas`, `pripominky_fronta`, `pripominky_zapis`, `pripominky[].polozky[].id`; diff klíčů proti HEAD jen tato pole, staré hodnoty shodné.
- **Zapnutí:** appka odškrtává jen při `pripominky_zapis` = rutina nainstalovaná **a** stav/pripominky-overeni.txt „ano“. Teď je false, ostrý Domov je beze změny (ověřeno: Doma 25 × `.radek`, popisek „jen ke čtení“).
- **Rutina** (`~/minie/skripty/pripominky_zapis.py`, `pripominky-zapis.command`, `launchd/cz.minie.pripominky.plist`): čeká na Vojtův kód ze schvalovače (žádost zmrazena 8:27). Při 1. běhu ověří id (jen čte) a vyvolá dotaz macOS na Automatizaci Terminál → Připomínky.
- **Ověřeno:** curl 400 pro Couple goals, FlashSport, cizí seznam id, neznámé id, text 201 znaků, nový řádek, op pridat, AppleScript v id; 403 cizí Origin, 415 text/plain; fronta nevznikla. Zápis do fronty, Vrátit po exportu, plná fronta a chyby jen pro platná id v kopii dat (MINIE=tmp). Rutina v kopii dat s vymyšlenými id: neplatné řádky zahozeny, hotovo+vrátit zrušeno, chyba 3× → konečná, pripominky.txt se při selhání exportu nepřepíše. `pripominky.py` bez i s `--json`: txt shodný (cmp). Prohlížeč (iframe 390 × 844 a 360 × 780, `?test=1&pripominky=1`): skutečné klepnutí → přeškrtnutí, toast, zmizení, Přehled „2 → 1 po termínu“, Vrátit → „zapisuji“; stavy chyba / konečná chyba / offline (toast) / starý export / Nákupy s hledáním; prohlizec.js zelené 30/30 (Přehled, Doma, Nákupy × normál, chyba, tmavý, 130 %, hodně), Přehled dole 619–665 (mez 679 / 664). kontrola.py bez nálezů, node --check OK.
- **Neověřeno:** AppleScript nad Připomínkami (sandbox relace osascript nepustí: -10004), tedy id = ZCKIDENTIFIER, skutečný zápis, opakované připomínky (kritérium 3), čas do 2 min, zavření okna Terminálu, Z3 na iPhonu. Service worker se v panelu prohlížeče neregistruje (chyba prohlížeče, sw.js 200 a domov-v19).
- **Vojta:** poslat kód ze schvalovače; u Macu povolit „Terminál chce ovládat Připomínky“; pak test s „Test Domova“ (termín včera) a „Test Domova opakovaná“ (denně) v Domácí práce, obě po testu smazat.

### Featura 1, doplnění 17. 12. dopoledne (Domov 95e9384, Minie 9f2ea98)
- **Pojistka opakovaných** (rozhodnutí vedoucí): položky s pravidlem opakování (19 z 22 Domácích prací) mají `opakovana: true`, server je odmítne 400 (ověřeno curl: hotovo i vrátit 400, neopakovaná 200, fronta nevznikla; v kopii dat s příznakem `stav/pripominky-opakovane-ok` projdou, se starým exportem je zamčené vše). Rutina je nezapíše (ověřeno nanečisto). Příznak založí vedoucí po Vojtově testu.
- **Prohlížeč (iframe 390, ?test=1&pripominky=1):** opakované a kalendářové řádky disabled, skutečné klepnutí na zaškrtávátko i na text → toast „Opakovanou připomínku zatím odškrtni v Připomínkách.“; neopakovaná (Mikrovlnka) se odškrtne; s `&opakovane=ok` server odmítne → toast chyby a řádek zůstane. prohlizec.js zelené 9/9 (Přehled, Doma, Nákupy × světlý, tmavý, chyba). Cache domov-v20. Vzhled vypnutého zaškrtávátka čeká na D9 (navrhy-ds/smaragd-1.5.md).
- **Rutina běží od 8:33** (Vojta poslal kód k 1. žádosti): ověření id „ano, 2/2“, Automatizace povolená, odškrtávání v appce zapnuté. Nainstalovaná je ale starší verze bez opakování, takže zatím jsou zamčené všechny položky. Po kódu ke 2. žádosti (pripominky-2, 8:33) zůstanou zamčené jen opakované.

## Featura 4: Kalendář na týden (Továrna, 17. 12.)

Podle FEATURY.md oddíl 4 včetně odrážek Kritika (popisek z pole `cas`, ranní okno před souhrnem = „ze včerejška“).
- **Data:** `~/minie/stav/kalendar-tyden.json` zapisuje ranní souhrn (bod 1d v `~/minie/prompty/ranni-souhrn-aplikace.md`, plánované úlohy ranni-souhrn-vsedni 6:45 a -vikend 8:35; jen text promptu, schvalovač ne). 17. 12. 8:35 zapsán jednorázově z konektoru (STALKING 1.0, 7 dní, 8 akcí, jen název a místo; vícedenní akce po dnech).
- **server.py (jen přidáno):** `/api/prehled` → `kalendar_tyden` (`{cas, akce[]}`, jen pole den/cas/nazev/celodenni/misto, neplatný nebo chybějící soubor = null). Diff proti stavu před změnou: nový jen tento klíč, ostatní shodné (liší se jen živý čas úlohy).
- **Appka (cache domov-v22):** karta Dnes bere dnešní akce ze STALKING, když je soubor z dneška (štítek „z Připomínek a kalendáře“), jinak dřívější Apple export bez „Scheduled Reminders“. Úkoly › Doma › „V kalendáři“ za skupinou Dnes: Dnes a Zítra rozbalené, „Další dny (n)“ sbalené; víc než 6 akcí dnes+zítra → Zítra se sbalí taky. `.osoba` A / V / oba podle předpony, čas nebo „celý den“. Akce shodná s připomínkou téhož dne jen 1× jako připomínka. Starý soubor: „· stav ze včerejška · kalendář se dnes nenačetl“ (štítek jen na „stav ze včerejška“, jinak na 360 px při 130 % přetekl). Prázdný týden / bez souboru: skupina se neukáže.
- **Testy:** `?test=1&kalendar=stary|chybi|prazdny|nejhorsi|dnes0` (test.js).
- **Ověřeno (iframe 390 × 844 a 360 × 780, 100 a 130 %):** Přehled dole 619 / 613 (ostrá), 665 / 659 (nejhorší den), krok 0; prohlizec.js zelené na Přehledu a Doma ve všech stavech, i 700 a 1000 px; klepnutí na řádek Dnes → #ukoly-kalendar se posune; offline lišta beze změny. Úkoly › Doma: 1,67 / 1,90 obrazovky (ostrá), nejhorší den 2,09 na 360.
- **Rozpočet Přehledu (oprava měření, 17. 12.):** 717 px při 130 % nebyla regrese. Měřila jsem bez `?rozpocet=`, takže ustupování počítalo s mezí prohlížeče bez safe area (lišta − 24 = 761 / 697), ne s 679 / 664. `ustup()` se od 5d5af2f nezměnil. S `?rozpocet=679|664` (stejně jako B5) vychází vše jako v B5: 390 živá 619 / 664 (130 %), hláška·nejhorší·hodně·offline 665 krok 0 / 672 krok 1 (130 %); 360 živá 619 / 664, ostatní 621 krok 1 / 619 krok 2 (130 %). S `kalendar=nejhorsi` stejně.
- **Design systém:** odstup `h3` v kartě zapsán jako D10 do `~/kod/tovarna/navrhy-ds/smaragd-1.5.md`, Smaragd beze změny.
- **Známá mez:** Úkoly › Doma na 360 v nejhorší den 2,08 obrazovky (130 %: 2,38). Zítra už je sbalené (7 akcí > 6), přebývá 5 dnešních akcí, které jsou podle FEATURY 4.2 rozbalené vždy. Bez skupiny V kalendáři 1,64.
- **Neověřeno:** kritérium 1 (zítřejší ranní běh souhrnu zapíše soubor sám), Z3 na Vojtově iPhonu.

## Featura 3 a 5: Soutěže › Na vás a K uplatnění (Továrna, 17. 12.)

Podle FEATURY.md oddíl 3 a 5 včetně Kritika (popisek odesílatele podle `kdo`: A „Odešli ze svého Gmailu.“, V „Odešli ze soutěžního Gmailu.“). Commity: Domov 5a69aa1 (cache v23), Minie deb9db6.
- **Data:** relace Soutěže zapíše `stav/souteze-ukony.json` (doplněk bodu 8 v `~/minie/prompty/souteze-relace.md`, vedoucí ho předá relaci) a ve Výhrách pevný tvar `uplatnit do RRRR-MM-DD` / `vyzvednout RRRR-MM-DD`; `skripty/souteze_statistiky.py` z toho dá výhrám `id`, `termin`, `akce` (bere i starší „30. 4. 2027“, takže Dramox má termín hned po příštím běhu). Hlášení z appky převezme relace v bodu 8b přes `skripty/souteze_hlaseni.py` (nacti / hotovo N, pod stejným zámkem jako server). Nic z toho není launchd, schvalovač není potřeba.
- **server.py (jen přidáno):** `/api/prehled` → `souteze_ukony` (bez prošlých a nahlášených, `kdo` zúžené na ty, na kom věc ještě je; neplatný soubor = null; jen e-mail s platnou adresou, odkaz jen http(s)) a `souteze_uplatnene`. `POST /api/souteze {id, kdo, stav: odeslano|vynechat|uplatneno|vratit}` → `~/minie/data/souteze-hlaseni.jsonl` (v .gitignore). Diff /api/prehled proti HEAD: nové jen tyto 2 klíče, ostatní shodné (kromě živého času úloh).
- **Appka:** Soutěže: odpověď → Na vás (Aničko / Vojto, od 600 vedle sebe) → K uplatnění → Výhry…; list zespodu (Napsat e-mail = `mailto:`, nic se neodesílá samo; Otevřít soutěž v novém okně; Odesláno; Vynechat); toast s Vrátit. Výhra v den termínu je v kartě Dnes přímo ze statistik (ne přes kalendář: nezávisí na konektoru Kalendáře ani na čerstvosti kalendar-tyden.json, pokryje i „uplatnit do“, žádné zdvojení). Bez souboru úkonů a bez polí termin je obrazovka jako po přestavbě A (ověřeno, 1,6 obrazovky).
- **Testy:** `?test=1&souteze=den|nejhorsi|stare|prazdne|chybi`, `&vyhry=1`, `&zapis=chyba`, `&stav=offline`.
- **Ověřeno (iframe 390 × 844 a 360 × 780, 100 a 130 %, světlý i tmavý, 600/700/839/1024):** prohlizec.js zelené ve všech stavech, nic přes střed na střední; skutečné klepnutí na řádek → list, Odesláno → řádek zmizí jen u dané osoby, toast, Vrátit → řádek zpět; Vynechat, Uplatněno, chyba zápisu (toast, list zůstane, zaškrtnutí zpět), offline (Odesláno a Vynechat vypnuté, mailto funguje); Přehled 619 / 664 (130 %), nejhorší 665 / 672 krok 1, beze změny. Server v kopii dat: validace, zúžení kdo, prošlé, Vrátit, zpracovaná hlášení; curl na ostrém: 400 neznámé id a stav, 403 cizí Origin, 415 text/plain, hlášení nevzniklo.
- **Známá mez (stav před 487e837):** Soutěže v nejhorším dni 3,1 obrazovky na 390 a 3,5 na 360 (130 %: 4,1), ostrý den 17. 12. 2,4 / 2,7. Položka pro oba je ve dvou kartách (FEATURY 3.3). Toast se zalomí do půlky okna (D11), řádek s termínem vpravo D12.
- **Neověřeno:** kritérium 1 a 3 druhou půlku (zítřejší běh relace s doplněným promptem), Z3 mailto na iPhonu, Aniččin výchozí účet v Mailu.

## Kalendář jen ze STALKING (17. 12., vedoucí)
Akce v kartě Dnes a ve skupině V kalendáři jen z `kalendar_tyden`. Export z Kalendáře na Macu (`kalendar`, stav/kalendar-dnes.txt) appka k akcím nepoužívá (nesynchronizuje se se STALKING, 17. 12. měl včerejší akce); pole v /api/prehled zůstává. Soubor ne z dneška: žádné akce, jen „stav ze včerejška · kalendář se dnes nenačetl“. Ověřeno `?test=1&kalendar=stary` (Přehled bez akcí, Doma jen popisek), živá data beze změny. Commit 1699cff, cache v24.

## Featura 2: Přidat na nákup (Továrna, 17. 12.)

Podle FEATURY.md oddíl 2 a odrážek Kritika u featury 1 (text do osascriptu jen přes argv). Commity: Domov fe8fca2 (cache v25), Minie 976f836 (rutina + žádost schvalovači).
- **server.py (jen přidáno):** `POST /api/pripominka {op: "pridat", seznam: "Nákupy", text}` → řádek `{op, seznam, klic, text, cas}` do `data/pripominky-fronta.jsonl` pod stejným zámkem; jen seznam Nákupy, text oříznutý 1–80 znaků, bez nového řádku a řídicích znaků, bez uvozovek, zpětného lomítka, «», ¬ a zpětného apostrofu a slov AppleScriptu/shellu (`do shell script`, `tell application`…). Duplicita (bez velikosti písmen, emoji, mezer; i poslední část podúkolu) proti exportu, frontě a právě zapisovaným → **409**. `{op: "zrusit", klic}` = Vrátit: nezapsané vyjme rovnou z fronty, zapsané/zapisované přidá řádek `zrusit` pro rutinu. `/api/prehled` navíc `pripominky_pridat` a `klic` ve `pripominky_fronta` (chyby přidání se ukazují 24 h). Pojistky featury 1 beze změny.
- **Zapnutí:** server přijme ostré přidání jen když rutina ohlásí `umi: [... "pridat" ...]` v `stav/pripominky-zapis.json` (jinak by nainstalovaná starší rutina řádek zahodila). Teď `pripominky_pridat: false` → ostrý Domov beze změny (ověřeno: v Nákupech pole není, ostré přidání vrací 400 „zatím není zapnuté“, fronta nevznikla).
- **Rutina:** `op pridat` → AppleScript `make new reminder` jen v seznamu Nákupy, seznam i text jen přes `on run argv`; nesplněná se stejným názvem = nic nepřidá („duplicita“). `zrusit` odškrtne právě přidanou podle id z odpovědi AppleScriptu (nikdy podle názvu, nic nemaže). Přidání a Vrátit v jedné dávce = nic. Řádky, které přijdou během běhu, zpracuje ve stejném běhu (nejvýš 3 kola). Žádost `schvalovani/pripominky.txt` zmrazena 9:12, kód odeslán Vojtovi.
- **Appka:** Nákupy: pole „Přidat na nákup“ pod hledáním (`.pole`, Enter nebo `.tlacitko.ikonove` plus, prázdný text = tlačítko vypnuté), skupina „Právě přidané“ (`.ukol` vypnuté, štítek „zapisuji“, klepnutí řekne proč), toast „Přidáno do Nákupů · zapíšu do Připomínek.“ + Vrátit, duplicita toast „Mléko už v Nákupech je.“, chyba `.hlaska.pozor` (znovu za 15 min / konečná „Zapiš to prosím do Připomínek.“), offline pole vypnuté s popiskem. Rozepsaný text přežije obnovení dat. Pole vedle tlačítka zatím v `.hlavicka-pod` (D13).
- **Testy:** `?test=1&pripominky=1` zapne pole (server ?test=1 ověří, nic nezapíše), `&pridat=ceka|chyba|chyba-konec`, `&stav=offline|prazdny`, `&zapis=chyba`.
- **Ověřeno:** curl na ostrém: 400 jiný seznam (Domácí práce, Opravit), 81 znaků, nový řádek, \u2028, AppleScript s uvozovkami i bez, prázdný text, neplatný klíč; 403 cizí Origin; 415 text/plain; 409 duplicita („2026 NÁKUPY 🛒“, „lvice  elsa“); 80 znaků 200; featura 1 Couple goals dál 400; fronta nevznikla. Server v kopii dat (MINIE=tmp) 10/10: zápis, duplicita proti frontě, Vrátit před zápisem vyjme, během zápisu → zrusit, neznámý klíč, chyba pro appku. Rutina nanečisto v kopii dat s podvrženým osascriptem 11/11 (neplatné řádky zahozeny, text jen v argv, zrusit podle id, duplicita, 3 pokusy → konečná, opakované dál zamčené, Vrátit během běhu). AppleScript přidání jde přeložit (osacompile 0); stejná kostra s textem `mléko" & (do shell script "touch …") & "` v argv vrátí text doslova, soubor nevznikl. Prohlížeč (iframe 390 × 844 a 360 × 780): skutečné psaní + Enter → Právě přidané se štítkem a toast, pole prázdné a s fokusem; „test domova MLÉKO“ → toast duplicity; plus → přidáno; Vrátit → položka zmizí, toast Vráceno. prohlizec.js zelené 18/18 (normál, čeká, chyba, konečná chyba, offline, tmavý, 130 %, prázdné, hodně × 390 a 360). Přehled 619 (mez 679) beze změny. kontrola.py bez nálezů.
- **Neověřeno (do skutečných Připomínek jsem nic nepřidala):** skutečný zápis do Nákupů, čas do 2 min, kritérium 5 (přidání a Vrátit do 5 s), iPhone (Z3).
- **Vojta:** poslat kód ze schvalovače k žádosti `cz.minie.pripominky` (9:12); po instalaci a 1. běhu rutiny (do 15 min) se pole v Nákupech ukáže samo. Pak test „Test Domova mléko“ podle FEATURY 2.5 (1–5) a testovací položky smazat.

## Soutěže: náhled 3 + Všechny (17. 12., commit 487e837, cache v26)
Karty Aničko / Vojto (Na vás) a K uplatnění ukazují 3 nejbližší položky a „Všechny n“ (list zespodu, řádky v něm otevřou úkon nebo výhru jako v kartě; ověřeno skutečným klepnutím: Všechny → Kultura21 → Odesláno → list zavřen, toast, karta Všechny 5).
- **Měření (prohlizec.js, obrazovek = výška / výška okna):**

| | 390 × 844 | 390, 130 % | 360 × 780 | 360, 130 % |
|---|---|---|---|---|
| `souteze=den` před → po | 2,6 → 2,6 | 3,1 → 3,1 | 2,9 → 2,8 | 3,5 → 3,4 |
| `souteze=nejhorsi` | 2,9 → 2,6 | 3,5 → 3,1 | 3,2 → 2,8 | 3,9 → 3,4 |
| nejhorší den (`nejhorsi&vyhry=1`) | **3,1 → 2,8** | 3,8 → 3,3 | **3,5 → 3,1** | 4,1 → 3,7 |

  600: 1,8, 700: 1,7, 1024: 1,6. prohlizec.js zelené všude (i tmavý, offline).
- **Cíl ≤ 2 nesplněn.** Na 390 v nejhorší den zbývá 2 363 px, na 2 obrazovky (1 688) chybí ~675 px. Většinu dělá druhý sloupec pod sebou (Celkem 130, Brzy výsledky 281, Kdo hraje 141, Po týdnech 78, Celý přehled 78) a Výhry 303. Otázka pro vedoucí v ROZHODNUTI.md zakázky.

### Soutěže do 2 obrazovek (17. 12., rozhodla vedoucí, commit bcd9dd6, cache v27)
„Všechny n“ je v záhlaví karty (Aničko, Vojto, K uplatnění, Výhry). Kdo hraje, Po týdnech a Celý přehled jsou ve sbaleném „Podrobnosti“. Brzy výsledky jsou jen v listu, v kartě Celkem zůstal řádek-odkaz s počtem. Ověřeno skutečným klepnutím: Brzy výsledky → list, Všechny 8 v záhlaví → list Výhry, Podrobnosti se rozbalí.

| nejhorší den (`souteze=nejhorsi&vyhry=1`) | 100 % | 130 % |
|---|---|---|
| 390 × 844 (před → po) | 2,8 → **1,95** | 3,3 → 2,35 |
| 360 × 780 | 3,1 → 2,14 | 3,7 → 2,58 |
| `souteze=den` 390 / 360 | 1,86 / 2,01 | 2,21 / 2,47 |

prohlizec.js zelené (390 a 360, 100 a 130 %, světlý i tmavý, offline, prázdné). R12 na 600/700/768/839 při 100 i 130 %: žádný text ani ovládání přes střed okna, 1,21–1,78 obrazovky. Mezera záhlaví → 1. řádek 8 px u všech karet, záhlaví se tlačítkem nezvětšilo (20–22 px, na 360 při 130 % 24 px).

## Přechod na Smaragd 1.5 (17. 12., cache v28)
Domov bere `/design-system/` (tokeny.css, komponenty.css, ikony) přímo z `~/minie/projekty/design-system/` přes server.py, nic se nekopíruje. Smaragd 1.5 (aebbca9) se tedy načetl sám, v appce se změnilo jen: `polePridat` je `div.pole › form.pole-akce` (obezlička `.hlavicka-pod` je pryč), `vpravoDal` dává `.vpravo` a šipku `dal` jako přímé dítě `a.radek`.
- **Ověřeno (iframe 390 × 844 a 360 × 780, 100 a 130 %), prohlizec.js zelené všude:**
  - Přehled s `?rozpocet=`: 390: 619 / 619 (kalendar=nejhorsi) / 665 (stav=nejhorsi + kalendar=nejhorsi), 130 %: 664 / 664 / 672 krok 1 (mez 679); 360: 619 / 619 / 621 krok 1, 130 %: 664 / 664 / 619 krok 2 (mez 664).
  - Úkoly › Doma s `kalendar=nejhorsi`: 390 1,85 (130 % 2,13), 360 2,08 (130 % 2,38).
  - Nákupy: pole a plus na jedné ose (rozdíl 0,0 px), plus 44 × 44, pole 314 / 284 px.
  - Vypnuté zaškrtávátko: opacity 0,45, kurzor default (zapnuté 1).
  - Toast: s Vrátit 366 z 390 a 336 z 360 (okno − 24), 2 řádky (360 při 130 %: 3), Vrátit 44 px; „Vráceno“ 118 px.
  - Soutěže v nejhorší den: 390 1,95 (130 % 2,35), 360 2,14 (2,58); šipka na středu řádku (0,0 px), `.vpravo` končí 12 px před ní.

## Rozbor Výzkumu, body 10–12 (21. 12., cache v55)
Pro Vojtu na 1 řádek (celý text a Hotovo v listu), Úkoly se otevřou nahoře, počet dnes zvlášť úkoly a akce, Mirasky s `?lang=cs`, ‹ z her napoprvé. Plán Továrny: štítek projektu a souhrn. Odpovědi tlačítky (v57, Vojta 21. 12. „Ano, bez peněz a účtů“): jen sekce 0 s dovětkem `| odpovědi: …`, server zakazuje peníze, účty, přístupy, vydání a správce (ODPOVEDI_ZAKAZ), stopa v data/odpovedi-domov.jsonl.

## Přehled podle osoby (21. 12., v59, Vojta ano, mění D34)

- Volba Anička / Vojta / Společný platí na zařízení (localStorage `domov-osoba`), změna dole na Přehledu v „Tohle zařízení“. Bez volby je společný Přehled s výzvou nahoře.
- Karta Pro tebe: Vojta Čeká na tebe a Soutěže, Anička Soutěže; prázdná se neukáže. Anička nemá hlášku pro Vojtu, Hry ani Dílnu.
- Vojta na 390 × 844: hláška Minie ustoupí (`ustup()`), v hlavičce zůstane „1 věc pro Vojtu“.
- Soutěže v Pro tebe jen z čerstvých dat (`M.ukony.stary`) a bez prošlých; jinak se řádek vynechá.
- Prošlo 320, 390, 1280 px při 100 a 200 % písma. Neověřeno: Safari a skutečný telefon.

## Rodokmen Fučíků a Vendryně 573 (24. 12., v62, Vojta ano)

- Rodokmen Fučíků má vlastní kartu vedle Rodokmenu Bruků (dřív „Rodokmen“). Vendryně 573 je pod Budovami.
- Karta se ukáže sama, jakmile server najde `web/dist-domov/index.html` (nic se nezapíná).
- Budovy: s jedním domem vede karta rovnou do Puchlovic, se dvěma otevře list s výběrem (`LISTY.budovy`). Výběr nahradí krok listu v historii, takže Zpět vede na Přehled nebo Projekty.
- Ověřeno naživo na 390 px 24. 12.: Fučíci i Vendryně včetně Zpět, list Budov z Přehledu i z Projektů. Neověřeno: Safari a skutečný telefon.

## Rozhodnutí s kartami (26. 12., v63, Vojta ano)

- `#rozhodnuti`: jedna otázka na obrazovku, obrázek (klepnutím zvětšit), varianty, poznámka, Později / Zpět, na konci přehled se Změnit. Řádek „Čeká N rozhodnutí“ je v kartě Pro tebe jen při volbě Vojta; Anička se na stránku nedostane ani přes adresu (je to jen v appce, ne přístupové právo).
- Otázky píše hlavní Minie do `~/minie/data/karty/otazky.json`, formát je v README vedle. Kontrola: `python3 server.py karty`.
- Odpovědi: `POST /api/karta` připíše řádek s `id` do `data/odpovedi-domov.jsonl`, platí poslední řádek karty, `zpet: true` = vzato zpět. Odpověď platí jen k otázce, na kterou padla. Starší odpovědi z Pro Vojtu (bez `id`) fungují dál.
- Hranice v `_karta()`: pole `druh` i text (KARTY_ZAKAZ). Ceny v našich hrách smí, skutečné placení, účty, přihlášení, správce a vydání ne.
- Obrázky `/karty-obrazky/…` jen z `data/hlaseni` a jen ty, na které karta odkazuje.
- `?test=1` má vždy zkušební karty (`app/test-karty.json`) a nic nezapisuje. Neověřeno: Safari, skutečný telefon, obrázky bez spojení přes service worker.
- **Slabé spojení (27. 12., v64 a v65, udělala hlavní Minie):** obrázky karet se načítají dopředu po jednom a při odesílání čekají (`prednactiKarty`), service worker je drží podle verze v adrese. Odpověď se při výpadku pošle jednou znovu (limit 20 s) a pak se appka zeptá `/api/karty`, jestli se zapsala, než ohlásí chybu. Kvůli opakování může mít karta v `odpovedi-domov.jsonl` dva stejné řádky, platí poslední.
- Server má frontu spojení 128 (`request_queue_size`), výchozích 5 při dávce obrázků spojení odmítalo.

## Knihy: cena v prodeji (28. 12.)

- `POST /api/knihy/navrh` zapíše ke knize v prodeji návrh nižší ceny (`priceProposal`), cenu samotnou nemění. `?test=1` jen ověří. S `kind: "sold"` je to návrh „možná prodáno“. Volá ho kontrola cen z relace Knihy, potvrzuje se na kartě. Popis polí: `~/minie/projekty/knizni-nakupy/README.md`.
- Očekávaný zisk v přehledu počítá se skutečnou cenou (`listPrice`), bez ní s odhadem.
- Neověřeno: Safari a skutečný telefon s klávesnicí.
- Původní odhady (`knihy_odhady`, vlákno `hlidej_odhady`): server drží `estFirst`, `estBuy` a `estHistory` podle `~/minie/data/knihy-odhady.json`, i když skript zapíše přímo do `knihy.json`. Bez toho souboru nedělá nic.

## Průchod celé appky (29. 12., v66)

- 390 px, všechny stránky i projekty, volby Vojta / Anička / Společný / bez volby, stavy prázdný, chyba, hodně, nejhorší, offline, načítání: nic nepřetéká, žádná chyba v konzoli (kromě registrace service workeru v panelu prohlížeče, viz výš).
- Opraveno: falešné „neproběhla“ u nočních buildů (server bere i logy `<rutina>-RRRRMMDD-HHMM.log`), jméno rutiny v upozornění, data ve výhrách a LEGO česky, „Čekají 3 rozhodnutí“, skloňování v Knihách a LEGO, čas soutěží (5:00), Připomínky a Kalendář mají v Stavu Minie každý svůj čas.
- Neověřeno: Safari, skutečný telefon, tmavý a světlý režim zvlášť, klepnutí na zápisy (jen čtení).

## Knihy: platby (30. 12.)

- `POST /api/knihy` bere nepovinné `pred` (položky, jak je stránka viděla před změnou). Když se mezitím změnily, vrátí 409 a nic nezapíše. Posílá ho stránka Knihy u plateb. Popis polí a přehledu: `~/minie/projekty/knizni-nakupy/README.md`.
- Neověřeno: Safari a skutečný telefon.

## Režim připomínek (1. 1. 2027, v67)

- **Ctrl+Shift+P** kdekoli v appce (i s fokusem v rámečku projektu) zapne režim, stejná zkratka nebo Esc ho vypne. Zelený rám kolem okna = zapnuto, klikání nespouští nic z appky, kolečko roluje dál.
- Klik vybere prvek, tažení oblast; poznámka, úprava, smazání, Odeslat vše. Cmd+Enter uloží poznámku. Rozepsané drží localStorage a mažou se až po potvrzení serveru.
- `app/pripominky.js`, styl na konci `app/app.css`. `POST /api/domov-pripominky` přidá řádky do `~/minie/data/domov-pripominky.jsonl` (mimo git, `?test=1` jen ověří), stejné id se nezapíše dvakrát. Hodnoty z formulářů se neposílají, u pole jen jeho popisek.
- Stav mění Minie: `python3 ~/kod/domov/server.py pripominka <id> prijato|pracuje|hotovo|zamitnuto` (další řádek `{id, cas, stav}`, platí poslední). Appka ho ukáže v panelu v Odeslané.
- Výřez obrazovky není: prohlížeč ho bez dotazu na sdílení obrazovky spolehlivě neudělá. Minie si ho podle selektoru a polohy udělá sama.
- Ověřeno na kopii dat a naživo v `?test=1`: Přehled i Knihy, obnovení stránky, chyba serveru, výpadek sítě, opakované odeslání, světlý i tmavý režim. Neověřeno: Safari, vypnuté prvky (tlačítko `disabled` se klikem vybere jako jeho okolí, jde obtáhnout).
