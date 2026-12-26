"use strict";
// Domov: testovací režim (?test=1). Načte se jen s ?test=1, v ostrém provozu nic nedělá.
// - Zápis (odškrtnutí) je jen naoko: nic se neposílá na /api/ukol. ?zapis=chyba nasimuluje selhání.
// - ?stav= upraví kopii živých dat jen v prohlížeči: hlaska, nejhorsi, prazdny, chyba, hodne, offline, nacitani.
// - ?pismo=130 zvětší tokeny --vel-* (jako zvětšení textu v telefonu), ?rezim=tmavy|svetly, ?limity=1 přidá ukázku limitů.
// - ?pripominky=1 zapne odškrtnutí sdílených Připomínek (featura 1) i bez nainstalované rutiny. Zápis jde na
//   /api/pripominka?test=1: server požadavek celý ověří, ale do fronty nic nezapíše; fronta je jen v prohlížeči.
//   &fronta=ceka|chyba|chyba-konec|vratit nasimuluje stav fronty u první domácí práce, &export=stary starý export,
//   &opakovane=ok odemkne opakované připomínky jen v prohlížeči (server je bez stav/pripominky-opakovane-ok dál odmítne).
//   Zapne i pole Přidat na nákup (featura 2): přidání jde na /api/pripominka?test=1 (server ověří text, seznam a duplicitu,
//   nic nezapíše), fronta je jen v prohlížeči. &pridat=ceka|chyba|chyba-konec přidá ukázkové přidání v tom stavu.
// - ?kalendar= (featura 4) upraví stav/kalendar-tyden.json jen v prohlížeči: stary (soubor ze včerejška: akce se nepočítají, i ranní okno
//   před souhrnem), chybi (soubor není), prazdny (týden bez akcí), nejhorsi (5 akcí dnes s dlouhými názvy, akce shodná
//   s připomínkou, vícedenní akce), dnes0 (dnes žádná akce, zítra ano).
// - ?souteze= (featura 3) nahradí stav/souteze-ukony.json jen v prohlížeči: den (ostrý den 17. 12. ze souteze-dnes.md:
//   3 karty v Chromu za oba = 6 k odkliknutí, ČRo Dvojka ručně), nejhorsi (den + 2 dlouhé názvy, e-mail pro A i pro V,
//   termín v poledne), stare (den, ale soubor ze včerejška), prazdne (vše odkliknuto), chybi (soubor není).
//   Zápis s id „TEST-…“ je jen naoko, jiné id jde na /api/souteze?test=1 (server ověří, nic nezapíše). &zapis=chyba = selhání.
// - Rozhodnutí: v testu jsou vždy zkušební karty z test-karty.json (&karty=0 žádné), odpovědi se nikam nezapíšou.
// - ?vyhry=1 (featura 5) přidá výhry s termínem: dnes (dlouhý název), za 2 dny, Dramox do 30. 4. 2027, prošlá před
//   3 dny (propadlo?), před 10 dny (zmizí) a uplatněná (v bloku není).
(() => {
  const P = new URLSearchParams(location.search), STAV = P.get("stav") || "";
  const html = document.documentElement;
  if (P.get("rezim")) html.dataset.rezim = P.get("rezim");
  if (P.get("pismo")) {
    const k = +P.get("pismo") / 100, cs = getComputedStyle(html);
    for (const v of ["xs", "s", "ms", "m", "karta", "l", "cislo", "xl", "xxl"]) {
      const t = cs.getPropertyValue(`--vel-${v}`).trim(), x = parseFloat(t); if (x) html.style.setProperty(`--vel-${v}`, x * k + (/[a-z]+$/.exec(t) || ["px"])[0]);
    }
  }
  const HLASKA = "Rohlík mě odhlásil. Přihlas se v appce Rohlíku na Macu, ať připravím páteční košík.";
  const kopie = (d) => JSON.parse(JSON.stringify(d));
  const datum = (t) => `${t.getDate()}. ${t.getMonth() + 1}. ${t.getFullYear()}`;
  const ted = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.ted); return new Date(+m[1], +m[2] - 1, +m[3]); };
  const sez = (d, n) => (d.pripominky || []).find((s) => s.nazev === n);

  const UPRAVY = {
    hlaska(d) { d.upozorneni = [HLASKA]; return d; },
    nejhorsi(d) { // 2 dnešní věci, 2 prošlé, dlouhá hláška
      const t = ted(d), dp = sez(d, "Domácí práce");
      if (dp) {
        const bez = dp.polozky.filter((x) => !x.termin);
        if (bez[0]) bez[0].termin = datum(t);
        if (!dp.polozky.some((x) => x.proslo)) { const y = new Date(t); y.setDate(y.getDate() - 2); (bez[1] || dp.polozky[0]).termin = datum(y); (bez[1] || dp.polozky[0]).proslo = true; }
        if (bez[2]) { const y = new Date(t); y.setDate(y.getDate() - 1); bez[2].termin = datum(y); bez[2].proslo = true; }
      }
      d.kalendar = [...(d.kalendar || []), "19:00 Leštidlo a sůl do myčky"];
      d.upozorneni = [HLASKA + " Bez přihlášení košík na sobotu nebude a nákup v pátek musíte objednat ručně."];
      return d;
    },
    prazdny(d) {
      for (const s of d.pripominky || []) s.polozky = [];
      d.kalendar = []; d.upozorneni = [];
      for (const u of d.ukoly_vojta || []) u.hotovo = true;
      for (const r of [...(d.ulohy.claude.ulohy || []), ...(d.ulohy.launchd.rutiny || [])]) if (r.stav === "pozor" || r.stav === "chyba") r.stav = "ok";
      const s = d.souteze_stat; s.vyhry = []; s.brzy_vysledky = []; s.po_tydnech = [];
      Object.assign(s.celkem, { hrano: 0, cekame: 0, vyhrano: 0, win_rate: 0, ziskano_kc: 0 });
      for (const k in s.osoby) Object.assign(s.osoby[k], { hrano: 0, cekame: 0, vyhrano: 0, prohrano: 0, ziskano_kc: 0 });
      d.souteze = "SOUHRN: dnes se nehrálo"; d.knihy.penize.vydelano = 0;
      d.majetek = { aktualizovano: d.majetek.aktualizovano, polozek: 0, k_overeni: 0, kategorie: [], navrhy_prodeje: [] };
      return d;
    },
    chyba(d) { d.pripominky = null; d.souteze_stat = { chyba: "soubor nejde přečíst" }; d.majetek = { chyba: "nejde přečíst" }; d.ulohy = null; return d; },
    hodne(d) { // 100 nákupů, 100 domácích věcí, 40 úkolů Vojty, 6 dnes, 9 prošlých, víc upozornění, limity, velké částky
      const t = ted(d), nak = sez(d, "Nákupy"), dp = sez(d, "Domácí práce");
      const z = nak.polozky.filter((x) => !x.termin).map((x) => x.text);
      while (nak.polozky.length < 100) { const i = nak.polozky.length; nak.polozky.push({ text: `${z[i % z.length]} (další ${Math.floor(i / z.length) + 2})`, termin: null, proslo: false }); }
      const zk = dp.polozky.map((x) => x.text);
      dp.polozky = Array.from({ length: 100 }, (_, i) => { const r = i < 9 ? -9 + i : i < 15 ? 0 : i; const x = new Date(t); x.setDate(x.getDate() + r);
        return { text: zk[i % zk.length] + (i < zk.length ? "" : ` (${Math.floor(i / zk.length) + 1}.)`), termin: datum(x), proslo: r < 0 }; });
      const otev = d.ukoly_vojta.filter((u) => !u.hotovo), dl = d.ukoly_vojta.reduce((a, b) => (b.text.length > a.text.length ? b : a));
      d.ukoly_vojta = [{ ...dl, hotovo: false, skupina: "1. Teď u Macu – rychlé (do 10 min)" },
        ...Array.from({ length: 39 }, (_, i) => ({ ...otev[i % otev.length], text: otev[i % otev.length].text + (i < otev.length ? "" : ` (${Math.floor(i / otev.length) + 1}.)`) })),
        ...d.ukoly_vojta.filter((u) => u.hotovo)].sort((a, b) => String(a.skupina).localeCompare(String(b.skupina)));
      d.upozorneni = [HLASKA, "Ranní export Připomínek se nepovedl, úkoly jsou ze včerejška. Zkusím to znovu v 7:30."];
      const r = (d.ulohy.launchd.rutiny || [])[0]; if (r) { r.stav = "chyba"; r.pozn = "Hlídač LEGA ráno nedoběhl, Bazoš neodpovídal. Zkusím to zítra ve 4:30."; }
      d.limity = { pet_hodin_zbyva: 22, pet_hodin_do: "23:00", tyden_zbyva: 89, cas: d.ted };
      const s = d.souteze_stat; s.vyhry = Array.from({ length: 12 }, (_, i) => s.vyhry[i % s.vyhry.length]); s.brzy_vysledky = Array.from({ length: 30 }, (_, i) => s.brzy_vysledky[i % s.brzy_vysledky.length]);
      s.celkem.ziskano_kc = 128950; d.knihy.penize.vydelano = 12450;
      for (const k of d.majetek.kategorie) if (k.polozky && k.polozky.length) { k.polozky = [...k.polozky, ...k.polozky, ...k.polozky]; k.polozek = k.polozky.length; }
      d.majetek.polozek = d.majetek.kategorie.reduce((a, k) => a + k.polozek, 0);
      return d;
    },
  };

  // Featura 1: fronta jen v prohlížeči (server v testu nic nezapíše)
  const FRONTA = [];
  function pripominky(d) {
    d.pripominky_zapis = true;
    const dp = sez(d, "Domácí práce"), prvni = dp && dp.polozky.find((x) => x.id);
    const F = P.get("fronta");
    if (prvni && F) d.pripominky_fronta = [...(d.pripominky_fronta || []), { op: F === "vratit" ? "vratit" : "hotovo", seznam: "Domácí práce", id: prvni.id,
      text: prvni.text, stav: F.startsWith("chyba") ? "chyba" : "ceka", znovu: F === "chyba" }];
    d.pripominky_fronta = [...(d.pripominky_fronta || []), ...FRONTA];
    if (P.get("opakovane") === "ok") d.pripominky_opakovane_ok = true;
    d.pripominky_pridat = true;
    const PR = P.get("pridat");
    if (PR) d.pripominky_fronta = [...d.pripominky_fronta, { op: "pridat", seznam: "Nákupy", klic: "0".repeat(32),
      text: "Sezamový olej na wok, ten tmavý v plechovce", stav: PR.startsWith("chyba") ? "chyba" : "ceka", znovu: PR === "chyba" }];
    if (P.get("export") === "stary") d.pripominky_cas = d.ted.slice(0, 11) + "06:30";
    return d;
  }

  // Featura 4: kalendář na týden
  const iso = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  const posun = (t, n) => { const x = new Date(t); x.setDate(x.getDate() + n); return x; };
  function kalendar(d, K) {
    const t = ted(d), dnes = iso(t);
    if (K === "chybi") { d.kalendar_tyden = null; return d; }
    if (!d.kalendar_tyden) d.kalendar_tyden = { cas: d.ted, akce: [] };
    const k = d.kalendar_tyden;
    if (K === "stary") k.cas = iso(posun(t, -1)) + "T06:45";
    if (K === "prazdny") k.akce = [];
    if (K === "dnes0") k.akce = k.akce.filter((a) => a.den !== dnes);
    if (K === "nejhorsi") {
      k.cas = dnes + "T06:45";
      const a = (den, cas, nazev) => ({ den, cas, nazev, celodenni: !cas, misto: "" });
      k.akce = [a(dnes, "", "A+V: Vánoční trhy na Staroměstském náměstí a pak svařák u Lenky a Ondry na Vinohradech"),
        a(dnes, "7:30", "V: Odvézt zimní pneumatiky do pneuservisu na Smíchově a vyzvednout letní"),
        a(dnes, "12:00", "A: Oběd s holkami z práce v bistru u Národního divadla"),
        a(dnes, "17:15", "V: Vyzvednout knihu z Aukra, Francouzská 60, nejpozději do 19:00"),
        a(dnes, "19:00", "A+V: Leštidlo a sůl do myčky"),
        a(dnes, "20:30", "Kino Lucerna: Duna, část druhá (rezervace na jméno Vojta)"),
        a(iso(posun(t, 1)), "16:45", "A+V: kino Duna"), a(iso(posun(t, 1)), "", "A: Volno"),
        ...[2, 3, 4].map((n) => a(iso(posun(t, n)), "", "V+A: Třinec")), a(iso(posun(t, 6)), "10:00", "V: Servis kola")];
      const dp = sez(d, "Domácí práce"); // shodná připomínka dnes: ukáže se jen jednou, jako připomínka
      if (dp) dp.polozky.push({ text: "Leštidlo a sůl do myčky \u{1F9FC}", termin: datum(t), proslo: false });
    }
    return d;
  }

  // Featura 3 a 5: Soutěže. Hlášení jen v prohlížeči; server by nahlášené vyřadil stejně (kdo se zúží).
  const HLASENI = new Map();
  const nahlaseno = (id, kdo) => { const x = HLASENI.get(`${id}|${kdo}`); return !!x && x !== "vratit"; };
  function poHlaseni(d) {
    if (d.souteze_ukony) d.souteze_ukony.ukony = d.souteze_ukony.ukony.map((x) => ({ ...x, kdo: x.kdo.filter((k) => !nahlaseno(x.id, k)) })).filter((x) => x.kdo.length);
    d.souteze_uplatnene = [...(d.souteze_uplatnene || []), ...[...HLASENI].filter(([k, v]) => v === "uplatneno").map(([k]) => k.split("|")[0])];
    return d;
  }
  function souteze(d, S) {
    if (S === "chybi") { d.souteze_ukony = null; return d; }
    const t = ted(d), dnes = iso(t), zitra = iso(posun(t, 1));
    const u = (id, kdo, typ, nazev, co, doKdy, x = {}) => ({ id: "TEST-" + id, kdo, typ, nazev, co, do: doKdy, ...x });
    const chrome = "Odpověď je vyplněná, zaškrtni captchu a Odeslat.";
    let ukony = [u("01", ["V", "A"], "chrome", "Prima Vánoční cesta 18: waterdrop Bestseller Set", chrome, dnes + "T23:59"),
      u("02", ["V", "A"], "chrome", "Prima Vánoční cesta 17: karta Fashion Arena 10 000 Kč", chrome, dnes + "T23:59"),
      u("03", ["V", "A"], "chrome", "Life4you: beauty balíček kolagen", "Zaškrtni reCAPTCHA a Odeslat.", dnes + "T23:59"),
      u("04", ["V", "A"], "odkaz", "ČRo Dvojka Vánoce v kufru (zájezd pro 2)", "Formulář se objeví během pořadu Dva na Dvojce, odpověď do půlnoci.", zitra + "T23:59", { odkaz: "https://dvojka.rozhlas.cz/" })];
    if (S === "nejhorsi") ukony = [...ukony,
      u("05", ["A"], "email", "Kultura21 Inkoust: vyhrajte dvě vstupenky na předpremiéru a podepsanou knihu s věnováním autora", "Pošli odpověď e-mailem.", iso(posun(t, 11)) + "T12:00",
        { komu: "souteze.redakce.kultura21@kultura21-nakladatelstvi.cz", predmet: "Soutěž Inkoust – odpověď", odpoved: "Ondřej Soukup, Vinohradská 1234/56, 120 00 Praha 2" }),
      u("06", ["V"], "email", "Skandinávský dům: vstupenky na koncert", "Pošli odpověď e-mailem.", dnes + "T12:00", { komu: "soutez@skandinavskydum.cz", predmet: "Soutěž vstupenky", odpoved: "Sibelius" }),
      u("07", ["V", "A"], "chrome", "Dr. Oetker adventní kalendář okénko 17: opiš kód z obrázku, zaškrtni souhlas se zpracováním a klikni Poslat", "Opiš kód z obrázku a klikni Poslat.", dnes + "T23:59")];
    if (S === "prazdne") ukony = [];
    d.souteze_ukony = { cas: (S === "stare" ? iso(posun(t, -1)) : dnes) + "T05:40", ukony };
    return d;
  }
  function vyhry(d) {
    const t = ted(d), s = d.souteze_stat; if (!s || !Array.isArray(s.vyhry)) return d;
    const v = (id, nazev, kdo, n, akce) => ({ datum: iso(posun(t, -5)), nazev, hodnota_kc: 500, stav: "", kdo, id: "TEST-" + id, termin: iso(posun(t, n)), akce });
    for (const x of s.vyhry) if (/Dramox/.test(x.nazev) && !x.termin) Object.assign(x, { id: "TEST-dramox", termin: "2027-04-30", akce: "uplatnit" });
    s.vyhry.push(v("v1", "2 vstupenky na Vánoční koncert FOK ve Smetanově síni Obecního domu, vyzvednout na pokladně do 19:00", "V", 0, "vyzvednout"),
      v("v2", "Poukaz do kina Lucerna", "A", 2, "uplatnit"), v("v3", "Voucher Rohlík 300 Kč", "V", -3, "uplatnit"),
      v("v4", "Stará výhra, propadlá před 10 dny", "V", -10, "uplatnit"), { ...v("v5", "Uplatněná výhra", "A", 5, null), stav: "uplatněno" });
    return d;
  }

  // Rozhodnutí: v testu vždy zkušební karty (app/test-karty.json); server odpověď ověří a nic nezapíše, stav drží prohlížeč
  const KARTY = new Map();
  async function karty(d) {
    d.karty = await (await fetch("/api/karty?test=1", { cache: "no-store" })).json();
    for (const k of d.karty.karty) { const o = KARTY.get(k.id); if (o && !o.zpet) k.odpoved = { volba: o.volba, poznamka: o.poznamka, cas: o.cas }; }
    if (P.get("karty") === "0") d.karty.karty = [];
    return d;
  }

  let zaloha = null;
  window.domovTest = {
    karta: (radek) => { KARTY.set(radek.id, radek); },
    async pripominka(telo) {
      if (P.get("zapis") === "chyba") throw new Error("test");
      const r = await fetch("/api/pripominka?test=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
      const o = await r.json().catch(() => ({}));
      console.info("test: /api/pripominka?test=1", r.status, o.ok ? "ověřeno, nic nezapsáno" : o.chyba);
      if (!r.ok || !o.test) throw new Error(String(r.status));
      FRONTA.push({ op: telo.op, seznam: telo.seznam, id: telo.id, text: telo.text, stav: "ceka", znovu: false });
    },
    async pridat(telo) { // featura 2: server ověří, nic nezapíše
      if (P.get("zapis") === "chyba") throw new Error("test");
      const r = await fetch("/api/pripominka?test=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
      const o = await r.json().catch(() => ({}));
      console.info("test: /api/pripominka?test=1", telo.op, r.status, o.ok ? "ověřeno, nic nezapsáno" : o.chyba);
      if (!r.ok || !o.test) throw new Error(String(r.status));
      if (telo.op === "zrusit") { const i = FRONTA.findIndex((x) => x.klic === telo.klic); if (i >= 0) FRONTA.splice(i, 1); return { ok: true }; }
      FRONTA.push({ op: "pridat", seznam: "Nákupy", klic: o.radek.klic, text: o.radek.text, stav: "ceka", znovu: false });
      return { ok: true, klic: o.radek.klic };
    },
    async ziskej() {
      if (STAV === "nacitani") return new Promise(() => {}); // načítání bez uložených dat: nikdy nedoběhne
      const r = await fetch("/api/prehled", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      let d = await karty(await r.json());
      if (P.get("limity")) d.limity = { pet_hodin_zbyva: 22, pet_hodin_do: "23:00", tyden_zbyva: 89, cas: d.ted };
      if (P.get("pripominky")) d = pripominky(d);
      if (P.get("kalendar")) d = kalendar(d, P.get("kalendar"));
      if (P.get("souteze")) d = souteze(d, P.get("souteze"));
      if (P.get("vyhry")) d = vyhry(d);
      if (P.get("souteze") || P.get("vyhry")) d = poHlaseni(d);
      if (STAV === "offline") { zaloha = { cas: new Date(Date.now() - 40 * 60000).toISOString(), d: UPRAVY.hlaska(kopie(d)) }; throw new Error("offline (test)"); }
      return UPRAVY[STAV] ? UPRAVY[STAV](kopie(d)) : d;
    },
    ulozene: () => zaloha,
    async soutez(telo) {
      if (P.get("zapis") === "chyba") throw new Error("test");
      if (String(telo.id).startsWith("TEST-")) { console.info("test: /api/souteze jen naoko", telo); HLASENI.set(`${telo.id}|${telo.kdo}`, telo.stav); return; }
      const r = await fetch("/api/souteze?test=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
      const o = await r.json().catch(() => ({}));
      console.info("test: /api/souteze?test=1", r.status, o.ok ? "ověřeno, nic nezapsáno" : o.chyba);
      if (!r.ok || !o.test) throw new Error(String(r.status));
    },
    zapis(text, hotovo) {
      console.info("test: zápis jen naoko", { text: text.slice(0, 40), hotovo });
      return new Promise((ok, ne) => setTimeout(() => (P.get("zapis") === "chyba" ? ne(new Error("test")) : ok()), 150));
    },
  };
})();
