"use strict";
// Domov: testovací režim (?test=1). Načte se jen s ?test=1, v ostrém provozu nic nedělá.
// - Zápis (odškrtnutí) je jen naoko: nic se neposílá na /api/ukol. ?zapis=chyba nasimuluje selhání.
// - ?stav= upraví kopii živých dat jen v prohlížeči: hlaska, nejhorsi, prazdny, chyba, hodne, offline, nacitani.
// - ?pismo=130 zvětší tokeny --vel-* (jako zvětšení textu v telefonu), ?rezim=tmavy|svetly, ?limity=1 přidá ukázku limitů.
// - ?pripominky=1 zapne odškrtnutí sdílených Připomínek (featura 1) i bez nainstalované rutiny. Zápis jde na
//   /api/pripominka?test=1: server požadavek celý ověří, ale do fronty nic nezapíše; fronta je jen v prohlížeči.
//   &fronta=ceka|chyba|chyba-konec|vratit nasimuluje stav fronty u první domácí práce, &export=stary starý export,
//   &opakovane=ok odemkne opakované připomínky jen v prohlížeči (server je bez stav/pripominky-opakovane-ok dál odmítne).
// - ?kalendar= (featura 4) upraví stav/kalendar-tyden.json jen v prohlížeči: stary (soubor ze včerejška, i ranní okno
//   před souhrnem), chybi (soubor není), prazdny (týden bez akcí), nejhorsi (5 akcí dnes s dlouhými názvy, akce shodná
//   s připomínkou, vícedenní akce), dnes0 (dnes žádná akce, zítra ano).
(() => {
  const P = new URLSearchParams(location.search), STAV = P.get("stav") || "";
  const html = document.documentElement;
  if (P.get("rezim")) html.dataset.rezim = P.get("rezim");
  if (P.get("pismo")) {
    const k = +P.get("pismo") / 100, cs = getComputedStyle(html);
    for (const v of ["xs", "s", "ms", "m", "karta", "l", "cislo", "xl", "xxl"]) {
      const x = parseFloat(cs.getPropertyValue(`--vel-${v}`)); if (x) html.style.setProperty(`--vel-${v}`, x * k + "px");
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

  let zaloha = null;
  window.domovTest = {
    async pripominka(telo) {
      if (P.get("zapis") === "chyba") throw new Error("test");
      const r = await fetch("/api/pripominka?test=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
      const o = await r.json().catch(() => ({}));
      console.info("test: /api/pripominka?test=1", r.status, o.ok ? "ověřeno, nic nezapsáno" : o.chyba);
      if (!r.ok || !o.test) throw new Error(String(r.status));
      FRONTA.push({ op: telo.op, seznam: telo.seznam, id: telo.id, text: telo.text, stav: "ceka", znovu: false });
    },
    async ziskej() {
      if (STAV === "nacitani") return new Promise(() => {}); // načítání bez uložených dat: nikdy nedoběhne
      const r = await fetch("/api/prehled", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      let d = await r.json();
      if (P.get("limity")) d.limity = { pet_hodin_zbyva: 22, pet_hodin_do: "23:00", tyden_zbyva: 89, cas: d.ted };
      if (P.get("pripominky")) d = pripominky(d);
      if (P.get("kalendar")) d = kalendar(d, P.get("kalendar"));
      if (STAV === "offline") { zaloha = { cas: new Date(Date.now() - 40 * 60000).toISOString(), d: UPRAVY.hlaska(kopie(d)) }; throw new Error("offline (test)"); }
      return UPRAVY[STAV] ? UPRAVY[STAV](kopie(d)) : d;
    },
    ulozene: () => zaloha,
    zapis(text, hotovo) {
      console.info("test: zápis jen naoko", { text: text.slice(0, 40), hotovo });
      return new Promise((ok, ne) => setTimeout(() => (P.get("zapis") === "chyba" ? ne(new Error("test")) : ok()), 150));
    },
  };
})();
