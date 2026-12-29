"use strict";
// Domov (nový, směr A Karty, Smaragd 1.4). Bez knihoven, data z /api/prehled. Zápisy: odškrtnutí úkolu Vojty (/api/ukol)
// a odškrtnutí sdílených Připomínek přes frontu (/api/pripominka, featura 1; zapne se, až běží rutina cz.minie.pripominky).
// Přidat na nákup: stejná fronta, op pridat / zrusit (featura 2; pole se ukáže, až to rutina umí: pripominky_pridat).
// Soutěže: Odesláno / Vynechat / Uplatněno přes /api/souteze (featura 3 a 5, zapisuje relace Soutěže).
// Podle ~/kod/tovarna/zakazky/domov/DETAIL.md. Obrazovky: Přehled · Úkoly · Nákupy · Projekty (lišta / panel),
// úroveň 2: Soutěže, Majetek, Stav Minie, projekt v rámečku. Cesty k API a /design-system/ absolutní, ostatní relativní.
// ?test=1 načte test.js: zápis jen naoko (mock), stavy přes ?stav=, ?pismo=130, ?rezim=tmavy, ?rozpocet=679.

const P = new URLSearchParams(location.search);
const TEST = P.has("test");
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NB = "\u202f"; // úzká nezlomitelná mezera (tisíce, %, Kč, °C)
const cislo = (n) => Math.round(n).toLocaleString("cs-CZ").replace(/\s/g, NB);
const kc = (n) => cislo(n) + NB + "Kč";
const ik = (i) => `<svg class="ikona" aria-hidden="true"><use href="/design-system/ikony.svg#${i}"/></svg>`;
const N = (x) => Number(x) || 0; // čísla z dat vždy jako čísla (nic se nevloží jako HTML)
const mnozne = (n0, a, b, c) => { const n = N(n0); return `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`; };
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu;
const cisty = (t) => String(t ?? "").replace(EMOJI, "").replace(/`/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const DNY = ["ne", "po", "út", "st", "čt", "pá", "so"];
const casZ = (iso) => (iso && iso.length >= 16 ? esc(String(iso).slice(11, 16).replace(/^0/, "")) : "");
const denZ = (iso) => { const [y, mo, dd] = String(iso).slice(0, 10).split("-"); return `${N(dd)}. ${N(mo)}.`; };
const casT = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
const isoCz = (t) => String(t ?? "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, mo, dd) => `${N(dd)}. ${N(mo)}. ${y}`); // datum uvnitř textu z dat
const den0 = (y, m, d) => new Date(y, m - 1, d);

// ---------- Stav appky ----------
let D = null;          // poslední data /api/prehled
let M = null;          // model odvozený z dat (priprav)
let offline = false;   // poslední načtení se nepovedlo
let nacitani = true;   // ještě nemáme žádná data
let casDat = null;     // kdy se data naposledy načetla
let predchozi = "prehled", aktualni = null, hledano = "";
const POZICE = {}; // poslední pozice rolování každé obrazovky
const PRIDANE_MISTNI = new Map(); // featura 2: přidání z tohoto zařízení, dokud je nepotvrdí /api/prehled (klíč → {text, zruseno, t})
let pridavam = ""; // rozepsaný text v poli Přidat na nákup (přežije překreslení)
const MISTNI = new Map(); // odškrtnutí Připomínek odeslaná z tohoto zařízení, dokud je nepotvrdí /api/prehled (id → {op, stav, t})

// ---------- Data → model ----------
const POCASI = { "drizzle": "mrholení", "rain": "déšť", "light rain": "slabý déšť", "heavy rain": "silný déšť", "showers": "přeháňky",
  "rain showers": "přeháňky", "snow": "sníh", "light snow": "slabé sněžení", "heavy snow": "husté sněžení", "snow showers": "sněhové přeháňky",
  "flurries": "poletování sněhu", "sleet": "déšť se sněhem", "wintry mix": "déšť se sněhem", "freezing rain": "mrznoucí déšť",
  "freezing drizzle": "mrznoucí mrholení", "cloudy": "zataženo", "overcast": "zataženo", "mostly cloudy": "převážně oblačno",
  "partly cloudy": "polojasno", "clear": "jasno", "sunny": "slunečno", "mostly sunny": "převážně slunečno", "mostly clear": "převážně jasno",
  "fog": "mlha", "haze": "opar", "windy": "větrno", "breezy": "větrno", "thunderstorms": "bouřky", "scattered thunderstorms": "místy bouřky" };

function datumCz(x) {
  const t = `${x.getDate()}. ${x.getMonth() + 1}.`;
  if (x.getFullYear() !== M.ted.getFullYear()) return `${t} ${x.getFullYear()}`;
  const r = Math.round((x - M.ted) / 864e5);
  return { 0: "dnes", 1: "zítra", "-1": "včera" }[r] || (r > 1 && r < 7 ? `${DNY[x.getDay()]} ${t}` : t);
}

// ---------- Featura 4: Kalendář na týden (STALKING 1.0, stav/kalendar-tyden.json z ranního souhrnu) ----------
// Akce jen ke čtení. Předpona „A:“, „V:“, „A+V:“ (i „V+A:“) se z textu odstraní a ukáže jako .osoba.
const ISO = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
const srovnej = (t) => cisty(t).toLowerCase();
function kalendarTyden(d, ted) {
  const k = d.kalendar_tyden;
  if (!k || typeof k !== "object" || !Array.isArray(k.akce)) return null;
  const c = /^(\d{4})-(\d{2})-(\d{2})/.exec(k.cas || "");
  const den = c ? den0(+c[1], +c[2], +c[3]) : null;
  const dny = new Map();
  for (const a of k.akce) {
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(a && a.den || ""));
    if (!dm) continue;
    const x = den0(+dm[1], +dm[2], +dm[3]), r = Math.round((x - ted) / 864e5);
    if (r < 0 || r > 6) continue;
    let t = cisty(a.nazev), kdo = "";
    if (/\[Scheduled Reminders\]\s*$/i.test(t)) continue;
    const p = /^(A\s*\+\s*V|V\s*\+\s*A|A|V)\s*:\s*/i.exec(t);
    if (p) { kdo = p[1].length > 1 ? "oba" : p[1].toUpperCase(); t = t.slice(p[0].length).trim(); }
    if (!t) continue;
    const cas = !a.celodenni && /^\d{1,2}:\d\d$/.test(a.cas || "") ? String(a.cas).replace(/^0(\d)/, "$1") : "";
    if (!dny.has(r)) dny.set(r, { den: x, r, akce: [] });
    dny.get(r).akce.push({ text: t, kdo, cas });
  }
  const serad = [...dny.values()].sort((a, b) => a.r - b.r);
  for (const x of serad) x.akce.sort((a, b) => (a.cas ? a.cas.padStart(5, "0") : "").localeCompare(b.cas ? b.cas.padStart(5, "0") : ""));
  return { cas: k.cas || "", den, cerstvy: !!den && +den === +ted, dny: serad };
}
// Akce shodná s připomínkou stejného dne se ukáže jen jednou, jako připomínka (připomínka dostane čas akce)
function kalendarBezZdvojeni(kal, pripominky) {
  if (!kal.cerstvy) kal.dny = []; // soubor ze včerejška: akce se nepočítají, ukáže se jen „stav ze včerejška“
  for (const x of kal.dny) {
    x.akce = x.akce.filter((a) => {
      const shoda = pripominky.find((p) => p.termin && +p.termin === +x.den && srovnej(p.text) === srovnej(a.text));
      if (shoda && a.cas && !shoda.cas) shoda.cas = a.cas;
      return !shoda;
    });
  }
  kal.dny = kal.dny.filter((x) => x.akce.length);
  kal.pocet = kal.dny.reduce((s, x) => s + x.akce.length, 0);
  // do karty Dnes jen z dnešního souboru (soubor ze včerejška by Dnes zkreslil)
  kal.dnes = kal.cerstvy && kal.dny[0] && kal.dny[0].r === 0 ? kal.dny[0].akce : [];
}
const OSOBA = { A: ["A", "Anička"], V: ["V", "Vojta"], oba: ["oba", "oba"] };
const osobaZnak = (kdo) => (OSOBA[kdo] ? `<span class="osoba${kdo === "oba" ? " oba" : ""}" aria-label="${OSOBA[kdo][1]}">${OSOBA[kdo][0]}</span> ` : "");
const akceKratce = (a) => (a.kdo === "A" ? "A: " : a.kdo === "V" ? "V: " : "") + a.text;
function popisekKalendare(kal) {
  if (kal.cerstvy) return `Společný kalendář STALKING 1.0 · stav z ${casZ(kal.cas)}`;
  const vcera = kal.den && Math.round((M.ted - kal.den) / 864e5) === 1;
  const kdy = !kal.den ? "" : vcera ? "ze včerejška" : `z ${kal.den.getDate()}. ${kal.den.getMonth() + 1}.`;
  // štítek drží jen „stav …“ (nezalamuje se), zbytek věty se zalomí jako text: na 360 px při 130 % by jinak přetekl
  return `Společný kalendář STALKING 1.0 · <span class="stitek pozor">stav ${kdy}</span> · kalendář se dnes nenačetl`;
}
function skupinaKalendar() {
  const kal = M.kal;
  if (kal && !kal.cerstvy) return `<section id="ukoly-kalendar"><h3 class="oddil">V kalendáři</h3><p class="slabe">${popisekKalendare(kal)}</p></section>`;
  if (!kal || !kal.pocet) return ""; // prázdný týden nebo bez souboru: skupina se neukazuje
  const radek = (a) => `<div class="radek"><span class="na-radek">${osobaZnak(a.kdo)}${esc(a.text)}</span><span class="vpravo">${a.cas ? esc(a.cas) : "celý den"}</span></div>`;
  const nadpis = (x) => x.r === 0 ? "Dnes" : x.r === 1 ? `Zítra · ${DNY[x.den.getDay()]} ${x.den.getDate()}. ${x.den.getMonth() + 1}.`
    : `${DNY[x.den.getDay()][0].toUpperCase()}${DNY[x.den.getDay()].slice(1)} ${x.den.getDate()}. ${x.den.getMonth() + 1}.`;
  const blok = (x) => `<h3>${nadpis(x)}</h3>` + x.akce.map(radek).join("");
  // Dnes a Zítra rozbalené; když by jich bylo víc než 6, Zítra se sbalí s dalšími dny (sekce do 2 obrazovek, FEATURY 4.6)
  const pocetDo = (r) => kal.dny.filter((x) => x.r <= r).reduce((s, x) => s + x.akce.length, 0);
  const mez = pocetDo(1) > 6 ? 0 : 1;
  const hned = kal.dny.filter((x) => x.r <= mez), dalsi = kal.dny.filter((x) => x.r > mez);
  const nDalsi = dalsi.reduce((s, x) => s + x.akce.length, 0);
  return `<section id="ukoly-kalendar"><h3 class="oddil" data-nazev="V kalendáři">V kalendáři (${kal.pocet})</h3><p class="slabe">${popisekKalendare(kal)}</p><div class="karta">`
    + hned.map(blok).join("")
    + (nDalsi ? `<details data-klic="ukoly-kalendar-dalsi"><summary>Další dny (${nDalsi})</summary>${dalsi.map(blok).join("")}</details>` : "")
    + "</div></section>";
}

function priprav(d) {
  const m = { chyby: new Set() };
  const t0 = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.ted || "");
  const ted = t0 ? den0(+t0[1], +t0[2], +t0[3]) : (() => { const x = new Date(); x.setHours(0, 0, 0, 0); return x; })();
  m.ted = ted;
  m.souhrn = `${DNY[ted.getDay()]} ${ted.getDate()}. ${ted.getMonth() + 1}.`;
  const p = /max\s*(-?[\d,]+).*?min\s*(-?[\d,]+).*?°C\s*,\s*([^,]+)/.exec(d.pocasi || "");
  if (p) {
    const [mx, mn] = [p[1], p[2]].map((x) => Math.round(parseFloat(x.replace(",", "."))));
    m.souhrn += ` · ${mn}–${mx}${NB}°C, ${POCASI[p[3].trim().toLowerCase()] || "srážky"}`;
  }

  const datum = (s) => { const c = String(s).replace(/\s/g, "").split(".").filter(Boolean).map(Number); return den0(c[2], c[1], c[0]); };
  // Featura 1: zápis do Připomínek jen s nainstalovanou rutinou. Stav položky = poslední operace z fronty (server), pak z tohoto zařízení.
  m.zapis = d.pripominky_zapis === true;
  const st = new Map();
  if (m.zapis) {
    for (const x of Array.isArray(d.pripominky_fronta) ? d.pripominky_fronta : []) if (x && x.id) st.set(String(x.id), x);
    for (const [id, x] of MISTNI) st.set(id, x);
  }
  m.cekaZapis = [...st.values()].filter((x) => x.stav === "ceka").length;
  m.pol = new Map(); m.chybyZapisu = [];
  function roztrid(nazvy) {
    const out = { proslo: [], dnes: [], tyden: [], pozdeji: [], opravit: [], bez: [] };
    for (const s of d.pripominky) {
      if (!nazvy.includes(s.nazev)) continue;
      for (const x of s.polozky || []) {
        const cast = cisty(x.text).split(" › ");
        const pol = { text: cast[cast.length - 1], nad: cast.length > 1 ? cast[0] : "", termin: null };
        if (m.zapis && x.id) {
          const z = st.get(String(x.id));
          if (z && z.op === "hotovo" && z.stav !== "chyba") continue; // odškrtnuté zmizí hned, ještě před novým exportem
          Object.assign(pol, { id: String(x.id), seznam: s.nazev, plny: cisty(x.text) || "položka", zapisuji: !!(z && z.op === "vratit" && z.stav === "ceka"),
            // pojistka: opakovanou připomínku jen v Připomínkách, dokud Vojta neověří kritérium 3 (server ji stejně odmítne)
            zamceno: x.opakovana === true && d.pripominky_opakovane_ok !== true });
          if (z && z.op === "hotovo" && z.stav === "chyba") m.chybyZapisu.push({ ...pol, znovu: z.znovu === true });
          m.pol.set(pol.id, pol);
        }
        if (s.nazev === "Opravit") { out.opravit.push(pol); continue; }
        if (!x.termin) { out.bez.push(pol); continue; }
        const t = datum(x.termin); pol.termin = t;
        if (x.proslo || t < ted) out.proslo.push(pol);
        else if (+t === +ted) out.dnes.push(pol);
        else if ((t - ted) / 864e5 <= 7) out.tyden.push(pol);
        else out.pozdeji.push(pol);
      }
    }
    return out;
  }
  try {
    if (!Array.isArray(d.pripominky)) throw new Error("pripominky");
    const doma = roztrid(["Domácí práce", "Opravit"]);
    doma.pozdeji.push(...doma.bez); delete doma.bez;
    // Kalendář: akce jen ze STALKING 1.0 (kalendar_tyden, Google konektor). Export z Kalendáře na Macu (pole kalendar,
    // stav/kalendar-dnes.txt) se se STALKING nesynchronizuje a obsahoval i včerejší akce (17. 12.), proto se k akcím
    // nepoužívá; pole v /api/prehled zůstává kvůli kompatibilitě. Týdenní soubor, který není z dneška, akce nedá.
    m.kal = kalendarTyden(d, ted);
    doma.dnes.sort((a, b) => (a.cas || "").padStart(5, "0").localeCompare((b.cas || "").padStart(5, "0")));
    if (m.kal) kalendarBezZdvojeni(m.kal, [...doma.proslo, ...doma.dnes, ...doma.tyden, ...doma.pozdeji]);
    m.doma = doma; m.pocetDoma = Object.values(doma).reduce((s, v) => s + v.length, 0);
    const n = roztrid(["Nákupy"]);
    pripravPridani(d, m);
    // Nákupy rozdělené jen v zobrazení (Vojta 20. 12. „udělej, ano“, Design 20. 12.); Připomínky se nemění.
    m.nakupy = { obchod: [], svatba: [], ostatni: [] };
    for (const [pole, prosle] of [[n.proslo, true], [[...n.dnes, ...n.tyden, ...n.pozdeji, ...n.bez], false]])
      for (const p of pole) { p.prosle = prosle; m.nakupy[zaradNakup(p, m.zDomova)].push(p); }
    m.pocetNakupy = m.nakupy.obchod.length; // karta Nákup a souhrn počítají jen Do obchodu
    m.pocetNakupyVse = m.nakupy.obchod.length + m.nakupy.svatba.length + m.nakupy.ostatni.length;
  } catch (e) { m.chyby.add("pripominky"); }

  if (Array.isArray(d.ukoly_vojta)) {
    d.ukoly_vojta.forEach((u, i) => { u.i = i; });
    m.otevrene = d.ukoly_vojta.filter((u) => !u.hotovo);
    m.hotove = d.ukoly_vojta.filter((u) => u.hotovo);
    m.skupiny = [];
    for (const u of m.otevrene) {
      const n = String(u.skupina || "").replace(/^\d+\.\s*/, "").replace(/\s*\([^)]*\)/g, "").trim() || "Úkoly";
      if (!m.skupiny.length || m.skupiny[m.skupiny.length - 1][0] !== n) m.skupiny.push([n, []]);
      m.skupiny[m.skupiny.length - 1][1].push(u);
    }
  } else { m.chyby.add("ukoly"); m.otevrene = []; m.hotove = []; m.skupiny = []; }

  const u = d.ulohy && typeof d.ulohy === "object" ? d.ulohy : {};
  const vse = [...((u.claude || {}).ulohy || []), ...((u.launchd || {}).rutiny || [])];
  m.spatne = vse.filter((x) => x.stav === "pozor" || x.stav === "chyba");
  m.hlasky = [...(Array.isArray(d.upozorneni) ? d.upozorneni : []).map(cisty).filter(Boolean),
    ...m.spatne.map((x) => cisty(x.pozn ? `${x.nazev}: ${x.pozn}` : `${x.nazev} nedoběhla. Podívám se na to.`))];
  if (!d.souteze_stat || typeof d.souteze_stat !== "object" || !d.souteze_stat.celkem) m.chyby.add("souteze");
  try { pripravSouteze(d, m); } catch (e) { m.ukony = null; m.kUplatneni = []; m.vyhryDnes = []; } // featura 3 a 5: chyba dat nesmí shodit zbytek
  return m;
}

// Smaragd 1.3 O1: akce „Všechny n“ v záhlaví karty (.karta > h2 > .tlacitko), krátký popisek; list zespodu z LISTY
const vsechnyH2 = (klic, n, al) => `<button class="tlacitko" type="button" data-list="${klic}" aria-label="${esc(al)}">Všechny ${n}</button>`;

// ---------- Featura 2: Přidat na nákup ----------
// Duplicita: bez velikosti písmen, emoji a nadbytečných mezer (stejně jako server); u podúkolu i jen poslední část.
const normNakup = (t) => cisty(t).toLocaleLowerCase("cs");
const velke = (t) => t.charAt(0).toLocaleUpperCase("cs") + t.slice(1);
// Zařazení položky Nákupů (Design 20. 12.): svatba a ostatní jen podle jasných slov, nejisté a přidané z Domova do obchodu.
const NAKUP_SVATBA = /obřad|svate?b|\bdj\b|prstýnk|fotokout|kniha hostů|jmenovk|první tanec|dortu|přípitek|formulář|cedul|do klopy|pro mamky|tradice|focení|fotografk|kahoot|tetovačk|o půlnoci|slovníček|na stránky/i;
const NAKUP_OSTATNI = /^(naplánovat|ani - prodat|sazka|když |vánoce$|\d{4} nákupy$)|babi filmy|^fotky|kája kubíková/i;
function zaradNakup(p, zDomova) {
  const t = (p.nad ? p.nad + " › " : "") + p.text;
  if (zDomova && zDomova.has(normNakup(p.text))) return "obchod";
  if (NAKUP_SVATBA.test(t)) return "svatba";
  if (NAKUP_OSTATNI.test(t)) return "ostatni";
  return "obchod";
}
function pripravPridani(d, m) {
  m.pridat = d.pripominky_pridat === true;
  m.nakupyNorm = new Set();
  for (const s of d.pripominky) if (s.nazev === "Nákupy") for (const x of s.polozky || []) {
    m.nakupyNorm.add(normNakup(x.text)); m.nakupyNorm.add(normNakup(String(x.text).split(" › ").pop()));
  }
  const fr = Array.isArray(d.pripominky_fronta) ? d.pripominky_fronta : [];
  m.zDomova = new Set(fr.filter((x) => x && x.op === "pridat" && x.text).map((x) => normNakup(cisty(x.text))));
  const zrusene = new Set(fr.filter((x) => x && x.op === "zrusit").map((x) => x.klic));
  for (const [k, x] of PRIDANE_MISTNI) if (x.zruseno) zrusene.add(k);
  const pol = new Map();
  for (const x of fr) if (x && x.op === "pridat" && x.klic && !zrusene.has(x.klic)) pol.set(x.klic, { klic: x.klic, text: cisty(x.text), stav: x.stav, znovu: x.znovu === true });
  for (const [k, x] of PRIDANE_MISTNI) if (!x.zruseno && !pol.has(k)) pol.set(k, { klic: k, text: x.text, stav: "ceka" });
  // čekající, které už jsou v exportu (zapsáno), do Právě přidané nepatří
  m.pridane = [...pol.values()].filter((x) => x.stav === "ceka" && !m.nakupyNorm.has(normNakup(x.text)));
  m.chybyPridani = [...pol.values()].filter((x) => x.stav === "chyba");
  for (const x of m.pridane) m.nakupyNorm.add(normNakup(x.text));
}

// Název úkolu (DETAIL oddíl 1, nález 9): do první dvojtečky, tečky, závorky nebo pomlčky, bez kódu, adres a cz.minie.
function nazevUkolu(t0) {
  let t = cisty(String(t0).replace(/`[^`]*`/g, "").replace(/\*\*/g, ""));
  t = t.replace(/\bcz\.minie\.([\w-]+)/g, "$1").replace(/\s*https?:\/\/\S+/g, "");
  const mm = /:|\. (?=[^\d(])| \(| – | - /.exec(t.slice(4)); // tečka v datu „23. 12. (…)“ název neukončí
  let r = mm ? t.slice(0, 4 + mm.index) : t;
  if (r.length < 10 && mm && mm[0] === ":") r = t.split(/,|\. | \(| – /)[0];
  if ((r.match(/„/g) || []).length > (r.match(/“/g) || []).length) { const k = t.indexOf("“", r.length); r = k > 0 ? t.slice(0, k + 1) : r.split("„")[0]; }
  return r.replace(/^[\s,;]+|[\s,;]+$/g, "");
}

function ziskano(klic) {
  try { return klic === "knihy" ? D.knihy.penize.vydelano || 0 : klic === "souteze" ? D.souteze_stat.celkem.ziskano_kc || 0 : 0; }
  catch (e) { return 0; } // bez dat dlaždice bez čísla, nikdy „—“
}

// ---------- Společné kousky ----------
function hlavicka(nadpis, pod, { obnovit = false, idH1 = "" } = {}) {
  // Od 600 px jen v levém sloupci (.mrizka > .vlevo, Smaragd 1.4): podnadpis tak nikdy nejde přes střed okna
  // Přehled (jediný s Obnovit) má hlavičku mimo mřížku: Obnovit je zarovnané s pravým okrajem karet (Design 21. 12.)
  const [pred, za] = obnovit ? ['<header class="hlavicka">', "</header>"] : ['<div class="mrizka"><header class="hlavicka vlevo">', "</header></div>"];
  return `${pred}<div class="na-radek"><h1 tabindex="-1"${idH1 ? ` id="${idH1}"` : ""}>${nadpis}</h1><p class="slabe na-radek" data-souhrn>${pod}</p></div>`
    + (obnovit ? `<button class="tlacitko ikonove" id="obnovit" type="button" aria-label="Obnovit" data-obnovit>${ik("obnovit")}</button>` : "") + za;
}
const hlavickaPod = (nadpis) => `<header class="hlavicka-pod"><a class="tlacitko ikonove" href="#prehled" aria-label="Zpět na Přehled" data-zpet>${ik("zpet")}</a><h1 tabindex="-1">${nadpis}</h1></header>`;
const karta_chyba = (ikona, nadpis, co) => `<section class="karta chyba"><h2>${ik(ikona)}${nadpis}<button class="tlacitko" type="button" data-obnovit>Zkusit znovu</button></h2><p class="slabe">${co}</p></section>`;
const kostraKarta = (nadpis, ikona, radku = 2) => `<section class="karta" aria-busy="true"><h2>${ik(ikona)}${nadpis}</h2>`
  + Array.from({ length: radku }, (_, i) => `<span class="kostra${i === radku - 1 ? " kratka" : ""}"></span>`).join("") + "</section>";
const vlevo = (html) => `<div class="mrizka">${html}</div>`;
function obrazovkaStav(ikona, nadpis, veta, { akce = "Zkusit znovu", cas = "", sloupec = true } = {}) {
  const h = `<div class="karta${sloupec ? " vlevo" : ""}"><div class="prazdne" role="status">${ik(ikona)}<b>${nadpis}</b>${veta}`
    + (akce ? `<br><button class="tlacitko" type="button" data-obnovit>${ik("obnovit")}${akce}</button>` : "")
    + (cas ? `<p>${cas}</p>` : "") + "</div></div>";
  return sloupec ? vlevo(h) : h;
}
const naposledy = () => (casDat ? `Naposledy načteno ${casDat.getDate()}. ${casDat.getMonth() + 1}. ${casT(casDat)}` : "");
function offlineText() {
  if (!casDat) return "Offline · odškrtnout půjde po připojení";
  const dnes = new Date().toDateString() === casDat.toDateString();
  return `Offline · odškrtnout půjde po připojení · data z ${dnes ? "" : `${casDat.getDate()}. ${casDat.getMonth() + 1}. `}${casT(casDat)}`;
}
const offlineHlaska = (trida = "", radek = true) => `<div class="hlaska${trida}" role="status">${ik("offline")}<span${radek ? ' class="na-radek"' : ""}>${esc(offlineText())}</span></div>`;
const offlineBlok = () => (offline && D ? vlevo(offlineHlaska(" vlevo", false)) : "");
const bezDat = () => obrazovkaStav("offline", "Minie neodpovídá", "Appka se nespojila s Macem. Jsi doma, nebo v Tailscale?");

// ---------- Přehled ----------
// Přehled podle osoby (Vojta 21. 12. „ano, postavit“, návrh Design; mění D34): volba platí jen na tomhle zařízení.
// a = Anička, v = Vojta, s = společný (dnešní Přehled), null = ještě nevybráno (společný s výzvou k volbě)
const OSOBY_P = { a: ["Anička", "pro Aničku"], v: ["Vojta", "pro Vojtu"], s: ["Společný", "společný"] };
let osobaP = null;
try { osobaP = localStorage.getItem("domov-osoba"); } catch (e) { /* soukromé okno: platí do zavření */ }
if (!Object.hasOwn(OSOBY_P, osobaP || "")) osobaP = null;
const hlaskaOsoba = () => `<a class="hlaska cela" href="#prehled" role="button" aria-haspopup="dialog" data-zmenit-osobu>${ik("profil")}<span class="na-radek">Pro koho je tenhle Přehled?</span>${ik("dal")}</a>`;
function kartaProTebe() {
  if (nacitani || (osobaP !== "a" && osobaP !== "v")) return "";
  const r = [], radek = (kam, b, t) => `<a class="radek" href="${kam}"><span class="na-radek"><b>${b}</b> · ${esc(t)}</span>${ik("dal")}</a>`;
  if (osobaP === "v" && kartyCekaji().length) r.push(`<a class="radek" href="#rozhodnuti" data-ceka-rozhodnuti><b class="na-radek">${[2, 3, 4].includes(kartyCekaji().length) ? "Čekají" : "Čeká"} ${kartyCekaji().length} rozhodnutí</b>${ik("dal")}</a>`);
  if (osobaP === "v" && D.karty && D.karty.chyba) r.push(`<a class="radek" href="#rozhodnuti"><span class="na-radek">Rozhodnutí se nenačetla</span>${ik("dal")}</a>`);
  if (osobaP === "v" && (M.otevrene || []).length) r.push(radek("#ukoly-vojta", "Čeká na tebe", mnozne(M.otevrene.length, "věc", "věci", "věcí")));
  // jen čerstvá data a běžící termíny (Design 21. 12.): stará nebo chybějící řádek vynechají, nic se neodhaduje
  const u = M.ukony && !M.ukony.stary ? M.ukony[osobaP.toUpperCase()].filter((x) => x.kdy >= new Date()) : [];
  if (u.length) {
    const dni = Math.round((den0(u[0].kdy.getFullYear(), u[0].kdy.getMonth() + 1, u[0].kdy.getDate()) - M.ted) / 864e5);
    r.push(radek("#souteze", "Soutěže", `${u.length}, první ${dni <= 0 ? "dnes" : dni === 1 ? "zítra" : `do ${u[0].kdy.getDate()}. ${u[0].kdy.getMonth() + 1}.`}`));
  }
  return r.length ? `<section class="karta" data-karta-pro-tebe><h2>${ik("profil")}Pro tebe</h2>${r.join("")}</section>` : "";
}
const toZarizeni = () => (osobaP ? `<h2 class="oddil">Tohle zařízení</h2><div class="mrizka"><section class="karta"><button type="button" class="radek" data-zmenit-osobu aria-haspopup="dialog">${ik("profil")}<span>Přehled ${OSOBY_P[osobaP][1]}</span><span class="vpravo">Změnit</span></button></section></div>` : "");
function otevriOsoby() {
  AKCE_U = null;
  const o = $("#list");
  $(".list", o).innerHTML = `<h2 id="list-nadpis" tabindex="-1">Pro koho je tenhle Přehled?</h2><p class="slabe">Platí jen na tomhle zařízení. Změníš to dole na Přehledu.</p>`
    + Object.entries(OSOBY_P).map(([k, [n]]) => `<button type="button" class="radek" data-osoba-p="${k}"${k === osobaP ? ' aria-current="true"' : ""}>${ik(k === "s" ? "domacnost" : "profil")}<span>${n}</span>${k === osobaP ? `<span class="vpravo">${ik("hotovo")}</span>` : ""}</button>`).join("")
    + '<div class="akce-dole"><button class="tlacitko plne" type="button" data-zavrit>Zavřít</button></div>';
  history.scrollRestoration = "manual"; // zavření listu (krok historie) jinak po volbě vrátí stránku dolů
  otevriList(); o.dataset.z = "osoba"; $("#list-nadpis").focus();
}
function vyberOsobu(k) {
  osobaP = k;
  try { localStorage.setItem("domov-osoba", k); } catch (e) { /* soukromé okno */ }
  zavriList(); vykresli();
  // zavření listu jde přes historii (popstate), nahoru až po něm
  setTimeout(() => { scrollTo(0, 0); const h1 = $('[data-obrazovka="prehled"] h1'); if (h1) h1.focus({ preventScroll: true }); history.scrollRestoration = "auto"; }, 80);
}
document.addEventListener("click", (ev) => {
  const t = ev.target.closest && ev.target.closest("[data-zmenit-osobu], [data-osoba-p]"); if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  if (t.dataset.osobaP) vyberOsobu(t.dataset.osobaP); else otevriOsoby();
}, true);
function hlaskaPrehled() {
  if (offline) return offlineHlaska(" cela").replace('class="hlaska', 'data-hlaska class="hlaska');
  if (!osobaP) return hlaskaOsoba(); // bez data-hlaska: volba při nedostatku místa neustupuje
  if (!M.hlasky.length || osobaP === "a") return ""; // věci pro Vojtu Anička nevidí
  // Smaragd 2.4 (D37): při problému lidská věta s adresátem, --pozor, bez cest a názvů rutin; podrobnosti ve Stavu Minie
  return `<a class="hlaska pozor cela" href="#minie" data-hlaska data-minie>${ik("pozor")}<span class="na-radek">Minie: ${esc(veciProVojtu())}</span>${ik("dal")}</a>`;
}

const veciProVojtu = (kratce) => { const n = M.hlasky.length;
  return kratce ? `${mnozne(n, "věc", "věci", "věcí")} pro Vojtu` : `${mnozne(n, "věc potřebuje", "věci potřebují", "věcí potřebuje")} Vojtu`; };
// Souhrn v hlavičce Přehledu (D37): den · počasí · stav Minie. Ustupuje počasí, stav Minie zůstává.
function souhrnPrehled() {
  // Smaragd 2.4: tečka je přímo v .slabe souhrnu; „Minie běží“ jen když nic nečeká na Vojtu
  if (!offline && !M.hlasky.length) return `<span data-souhrn-zaklad>${esc(M.souhrn)}</span> · <span class="tecka" aria-hidden="true"></span><span data-souhrn-minie>Minie běží</span>`;
  const zbytek = (offline || !osobaP) && M.hlasky.length && osobaP !== "a" ? ` · ${esc(veciProVojtu(true))}` : "";
  return `<span data-souhrn-zaklad>${esc(M.souhrn)}</span><span data-souhrn-minie>${zbytek}</span>`;
}
// Karta Nákup (D34): Rohlík a Do obchodu, nejvýš 2 řádky, obojí vede do Nákupů
function kartaNakup() {
  if (nacitani) return "";
  const ro = rohlikText(), n = M.pocetNakupy || 0, r = [];
  if (ro) r.push(`<a class="radek" href="#nakupy"><span class="na-radek"><b>Rohlík</b> · ${esc(ro.hlavni)}${ro.dulezite && ro.pod ? ` · ${esc(ro.pod)}` : ""}</span>${ik("dal")}</a>`);
  if (n) r.push(`<a class="radek" href="#nakupy"><span class="na-radek"><b>Do obchodu</b> · ${esc(mnozne(n, "položka", "položky", "položek"))}</span>${ik("dal")}</a>`);
  if (!r.length) return "";
  return `<section class="karta" data-karta-nakup><h2>${ik("nakupy")}Nákup</h2>${r.join("")}</section>`;
}
// Dílna (D34): technika na konci Přehledu; řádek Stavu Minie nese upozornění a limity
function stavMinieKratce() {
  if (nacitani || !D) return "";
  const lim = D.limity, t = tempo(), c = [];
  c.push(M.hlasky.length ? mnozne(M.hlasky.length, "upozornění", "upozornění", "upozornění") : "✓ vše běží");
  if (lim && lim.pet_hodin_zbyva != null) c.push(`5h ${N(100 - lim.pet_hodin_zbyva)}${NB}%`);
  if (lim && lim.tyden_zbyva != null) c.push(`týden ${N(100 - lim.tyden_zbyva)}${NB}%${t ? (t.ok ? " (stíháme)" : " (nestíháme)") : ""}`);
  return c.join(" · ");
}
const DILNA = [["Stav Minie", "rutiny", "#minie"], ["Plány", "kalendar", "#projekt/plany"], ["Týmy a agenti", "projekty", "#projekt/tymy"], ["Design systém", "upravit", "#projekt/design-system"]];
function dilna() {
  const a = DILNA.map(([n, i, u]) => {
    const st = n === "Stav Minie" ? stavMinieKratce() : n === "Plány" ? "hlavní plán a plány oblastí" : stavDlazdice(n);
    return `<a href="${u}"${st ? ` aria-label="${n}, ${esc(st)}"` : ""}>${ik(i)}<b class="na-radek">${n}</b>${st ? `<span>${esc(st)}</span>` : ""}</a>`;
  });
  return `<h2 class="oddil">Dílna</h2><div class="mrizka" data-dilna><nav class="dlazdice male" aria-label="Dílna">${a.slice(0, 2).join("")}</nav>`
    + `<nav class="dlazdice male" aria-label="Dílna, další">${a.slice(2).join("")}</nav></div>`;
}

// Rohlík (rozbor Výzkumu 19. 12., bod 4): data píše relace Rohlík do stav/rohlik-domov.json
function rohlikText() {
  const r = D && D.rohlik; if (!r || typeof r !== "object") return null;
  const dny = ["ne", "po", "út", "st", "čt", "pá", "so"], kdy = () => {
    if (!r.od) return "";
    const d = new Date(r.od), dnes = new Date(), z = new Date(); z.setDate(dnes.getDate() + 1);
    const den = d.toDateString() === dnes.toDateString() ? "dnes" : d.toDateString() === z.toDateString() ? "zítra" : `${dny[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`;
    return `${den} ${casZ(r.od)}${r.do ? "–" + casZ(r.do) : ""}`;
  };
  const pol = r.polozek ? mnozne(r.polozek, "položka", "položky", "položek") : "";
  if (r.stav === "objednano") return { hlavni: `přijede ${kdy() || "brzy"}`, pod: pol, dulezite: true };
  if (r.stav === "kosik") return { hlavni: "košík je připravený", pod: [pol, "objednávku odešlete v appce Rohlík"].filter(Boolean).join(" · "), dulezite: true };
  if (r.stav === "doruceno") return { hlavni: "doručeno", pod: r.pozn, dulezite: false };
  return { hlavni: "nic objednaného", pod: r.pozn, dulezite: false };
}
function kartaDnes() {
  if (nacitani) return kostraKarta("Dnes", "dnes", 2);
  if (M.chyby.has("pripominky")) return karta_chyba("dnes", "Dnes", "Připomínky se nenačetly, ostatní je v pořádku");
  const ak = (M.kal && M.kal.dnes) || [], pr = M.doma.proslo;
  // Featura 4: dnešní připomínky a dnešní akce ze STALKING v jednom řádku, podle času
  // Featura 5: výhra v den termínu přímo ze statistik soutěží (bez času, na začátek řádku)
  const dd = [...M.doma.dnes.map((x) => ({ cas: x.cas || "", text: x.text })), ...ak.map((a) => ({ cas: a.cas, text: akceKratce(a) })),
    ...(M.vyhryDnes || []).map((v) => ({ cas: "", text: vyhraKratce(v) }))]
    .sort((a, b) => (a.cas ? a.cas.padStart(5, "0") : "").localeCompare(b.cas ? b.cas.padStart(5, "0") : ""));
  // Úkoly a akce zvlášť, aby počet seděl se skupinami v Úkolech (rozbor 19. 12., bod 12)
  const druhy = [[M.doma.dnes.length, "úkol", "úkoly", "úkolů"], [ak.length, "akce", "akce", "akcí"], [(M.vyhryDnes || []).length, "výhra", "výhry", "výher"]].filter(([n]) => n);
  const pocetDnes = `${druhy.map((x) => mnozne(...x)).join(" a ")} dnes`;
  let h = "";
  if (dd.length) {
    const kam = M.doma.dnes.length ? "#ukoly-dnes" : ak.length ? "#ukoly-kalendar" : "#souteze";
    h += `<a class="radek" href="${kam}" data-plny><span class="na-radek"><b>${pocetDnes}</b> · ${esc(dd.map((x) => (x.cas ? x.cas + " " : "") + x.text).join(", "))}</span>${ik("dal")}</a>`;
  }
  if (pr.length) h += `<a class="radek prosle" href="#ukoly-proslo" data-plny><span class="na-radek"><b>${pr.length} po termínu</b> · ${esc(pr.map((x) => x.text).join(", "))}</span>${ik("dal")}</a>`;
  if (!h) h = '<p class="slabe">Dnes nic. Užij si to.</p>';
  else { // krok 1 ustupování: obojí do 1 řádku, zapne se jen když se dlaždice nevejdou
    const sl = [dd.length ? pocetDnes : "", pr.length ? `${pr.length} po termínu` : ""].filter(Boolean).join(" · ");
    h += `<a class="radek${pr.length ? " prosle" : ""}" href="#ukoly-doma" data-krok1 hidden><span class="na-radek"><b>${sl}</b></span>${ik("dal")}</a>`;
  }
  return `<section class="karta" data-karta-dnes><h2>${ik("dnes")}Dnes <span class="stitek">${ak.length ? "z Připomínek a kalendáře" : "z Připomínek"}</span></h2>${h}</section>`;
}

// Odkazy v textech (F2): [text](url) a holé http(s) adresy, jako starý inline(). Text se escapuje, povolené jen http(s).
// Holá adresa se ukáže jako doména (jako ve starém Domově), takže dlouhé adresy nepřetečou (F7).
const ODKAZ = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|https?:\/\/[^\s<>()"]+/g;
function odkazy(t0, text = esc) {
  // Cesty k souborům („(stav/kontrola-zaloha-minie.txt)“) jsou pro lidi žargon, v textu je vynecháme (rozbor Výzkumu, bod 12)
  const t = String(t0 ?? "").replace(/\s*\((?:stav|data|logy|skripty)\/[^)\s]+\)/g, ""); let out = "", i = 0;
  for (const m of t.matchAll(ODKAZ)) {
    let url = m[2] || m[0], popis = m[1], konec = "";
    if (!m[2]) { konec = (/[.,;:!?]+$/.exec(url) || [""])[0]; url = url.slice(0, url.length - konec.length); popis = url.replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$/, ""); }
    out += text(t.slice(i, m.index)) + `<a href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(popis)}">${zlom(popis)}</a>` + esc(konec);
    i = m.index + m[0].length;
  }
  return out + text(t.slice(i));
}
// Celé znění úkolu: dlouhé cesty a adresy se smí zalomit za / . _ - (jinak by v úzkém sloupci přetekly)
// a když ani díl mezi nimi nestačí (e-mail, doména při písmu 200 %), smí se zlomit kdekoli (Design 21. 12., Smaragd 2.4.6)
const zlom = (t) => String(t ?? "").replace(/\S{16,}|[^\S]+|\S+/g, (w) => (w.length < 16 || !w.trim() ? esc(w) : `<span style="overflow-wrap:anywhere">${w.split(/(?<=[/._@-])/).map(esc).join("<wbr>")}</span>`));
function ukolRadek(u, kratky) {
  const t = cisty(u.text);
  // Rozbor Výzkumu 19. 12., bod 11: úkol na 1 řádek (bez závorky s původem a datem), celý text v listu po klepnutí
  if (!kratky) {
    const radek = t.replace(/\s*\([^()]*\d{1,2}\. \d{1,2}\.[^()]*\)/g, "");
    return `<div class="ukol${u.hotovo ? " hotovo" : ""}"><label class="zaskrt"><input type="checkbox" data-ukol="${u.i}" aria-label="Hotovo: ${esc(radek)}"${u.hotovo ? " checked" : ""}></label>`
      + `<button type="button" class="na-radek" aria-haspopup="dialog" data-ukol-vojta="${u.i}">${esc(radek)}</button></div>`;
  }
  return `<label class="ukol${u.hotovo ? " hotovo" : ""}"><input type="checkbox" data-ukol="${u.i}" aria-label="${esc(t)}"${u.hotovo ? " checked" : ""}>`
    + `<span${kratky ? ' class="na-radek"' : ""}>${kratky ? esc(nazevUkolu(u.text)) : odkazy(t, zlom)}</span></label>`;
}


const DLAZDICE = [["Knihy", "dokument", "#projekt/knizni-nakupy", "knihy"], ["Soutěže", "soutez", "#souteze", "souteze"],
  ["LEGO", "cena", "#projekt/lego-hlidac"], ["Rodokmen Bruků", "rodokmen", "#projekt/rodokmen"], ["Rodokmen Fučíků", "rodokmen", "#projekt/rodokmen-fucik"],
  ["Budovy", "domacnost", "#projekt/dum-puchlovice"], ["Všechny", "dal", "#projekty"]]; // Smaragd 2.4 (D34): Design systém a Týmy jsou v Dílně
// Hry na Přehledu (Vojta 18. 12.: „hry jako karty na homepage pro rychlý přístup“); otevírají se v rámečku s tlačítkem Zpět
const HRY = [["Mirasky", "hra", "tovarna/mirasky-hra", "hvězdy před spaním"], ["Catlight", "kocka", "tovarna/catlight", "Blues běží domů"]];
function hry() {
  const a = HRY.map(([n, i, c, popis]) => `<a href="#projekt/${c}" aria-label="${n}, hra, ${popis}">${ik(i)}<b class="na-radek">${n}</b><span>${popis}</span></a>`);
  return `<h2 class="oddil">Hry</h2><div class="mrizka" data-hry>${a.map((x) => `<nav class="dlazdice male" aria-label="Hra">${x}</nav>`).join("")}</div>`;
}

// Smaragd 1.10 (D29): velké karty s jedním řádkem stavu (stejná čísla jako v Projektech)
function stavDlazdice(n) {
  if (nacitani || !D) return "";
  const p = Object.fromEntries((D.projekty || []).map((x) => [x.slozka, x]));
  const poc = (s, a, b, c) => { const x = (p[s] || {}).pocet; return x ? mnozne(x, a, b, c) : ""; };
  const k = D.knihy || {}, l = (D.lego || {}).stats || {};
  if (n === "Knihy") return ziskano("knihy") ? `ušetřeno ${kc(ziskano("knihy"))}` : k.nalezeno ? mnozne(k.nalezeno, "tip", "tipy", "tipů") : "";
  if (n === "Soutěže") return ziskano("souteze") ? `získáno ${kc(ziskano("souteze"))}` : "";
  if (n === "LEGO") return l.deals ? mnozne(l.deals, "příležitost", "příležitosti", "příležitostí") : "";
  if (n === "Rodokmen Bruků") return poc("rodokmen", "osoba", "osoby", "osob");
  if (n === "Rodokmen Fučíků") return poc("rodokmen-fucik", "osoba", "osoby", "osob");
  if (n === "Budovy") return maProjekt("dum-vendryne") ? "Puchlovice, Vendryně" : poc("dum-puchlovice", "dům", "domy", "domů");
  if (n === "Design systém") return "Smaragd · živá ukázka";
  if (n === "Týmy a agenti") return "továrny a jejich agenti";
  return "";
}
// Rodokmen Fučíků a dům Vendryně 573 (Vojta 24. 12.): server je pošle, až mají sestavený web; do té doby se neukážou.
const maProjekt = (s) => !!D && (D.projekty || []).some((x) => x.slozka === s);
// Budovy: s jedním domem vede karta rovnou do něj, se dvěma otevře list s výběrem (Smaragd: hloubka nejvýš 2, hlubší je list)
const listBudov = () => (maProjekt("dum-vendryne") ? ' data-list="budovy" aria-haspopup="dialog"' : "");
function pripravBudovy() {
  const r = (n, s) => { const x = ((D && D.projekty) || []).find((y) => y.slozka === s); if (!x) return "";
    return `<a class="radek" href="#projekt/${s}" data-budova><span class="na-radek"><b>${n}</b>${x.pocet > 1 ? ` · ${esc(mnozne(x.pocet, "dům", "domy", "domů"))}` : ""}</span>${ik("dal")}</a>`; };
  LISTY.budovy = `<h2 id="list-nadpis">Budovy</h2>${r("Puchlovice", "dum-puchlovice")}${r("Vendryně 573", "dum-vendryne")}`;
}
function dlazdice() {
  const a = DLAZDICE.filter(([n]) => n !== "Rodokmen Fučíků" || maProjekt("rodokmen-fucik")).map(([n, i, u]) => {
    if (n === "Všechny") return `<a class="vsechny" href="${u}" aria-label="Všechny projekty">${ik(i)}<b class="na-radek">${n}</b></a>`;
    const st = stavDlazdice(n);
    return `<a href="${u}"${n === "Budovy" ? listBudov() : ""}${st ? ` aria-label="${n}, ${esc(st)}"` : ""}>${ik(i)}<b class="na-radek">${n}</b>${st ? `<span>${esc(st)}</span>` : ""}</a>`;
  });
  // Smaragd 1.4 (D6) a 1.10 (D29): dva .dlazdice.male v .mrizka, na kompaktní pod sebou, od 600 px dva sloupce karet
  return `<div class="mrizka" data-dlazdice><nav class="dlazdice male" aria-label="Projekty">${a.slice(0, 3).join("")}</nav>`
    + `<nav class="dlazdice male" aria-label="Projekty, další">${a.slice(3).join("")}</nav></div>`;
}

function obrazovkaPrehled() {
  const pod = nacitani ? '<span class="kostra kratka"></span>' : souhrnPrehled();
  const hl = nacitani ? "" : hlaskaPrehled();
  // Smaragd 2.4 (D34, Vojta 19. 12.): Dnes → Nákup → Projekty → Hry → Dílna; technika jen v Dílně, nahoře jen stav (D37)
  const nk = kartaNakup();
  return hlavicka("Přehled", pod, { obnovit: true })
    // hláška a karty ve společné mřížce, aby mezi nimi byla mezera mřížky (Design 21. 12.); karty mají vlastní vnitřní,
    // jinak by .cela přes všechny stopy zrušila auto-fit a dvě karty by na široké nezabraly každá půlku
    + (hl ? `<div class="mrizka">${hl}<div class="mrizka cela">${kartaDnes()}${nk}${kartaProTebe()}</div></div>` : `<div class="mrizka">${kartaDnes()}${nk}${kartaProTebe()}</div>`) + `<h2 class="oddil">Projekty</h2>` + dlazdice() + (osobaP === "a" ? "" : hry() + dilna()) + (nacitani ? "" : toZarizeni());
}

// Přehled ustupuje podle Smaragdu 1.3/1.10, měří začátek první karty projektů proti horní hraně lišty (ne podle velikosti okna)
function ustup() {
  const o = $('[data-obrazovka="prehled"]'); if (!o || o.hidden || nacitani) return;
  const karta = $("[data-karta-dnes]", o), k1 = karta && $("[data-krok1]", karta), hl = $("[data-hlaska]", o), sh = $("[data-souhrn]", o);
  // vrátit na krok 0
  const plne = karta ? $$("[data-plny]", karta) : [];
  plne.forEach((a) => (a.hidden = false)); if (k1) { k1.hidden = true; if (plne.length) plne.at(-1).after(k1); }
  if (hl) hl.hidden = false;
  const shZ = sh && $("[data-souhrn-zaklad]", sh), shM = sh && $("[data-souhrn-minie]", sh);
  if (shZ) { shZ.dataset.text = shZ.dataset.text || shZ.textContent; shZ.textContent = shZ.dataset.text; }
  if (shM) { shM.dataset.html = shM.dataset.html ?? shM.innerHTML; shM.innerHTML = shM.dataset.html; }
  const dl = $("[data-dlazdice]", o), lis = $(".lista");
  const mez = () => (P.get("rozpocet") ? +P.get("rozpocet") : innerWidth < 840 ? lis.getBoundingClientRect().top - 24 : innerHeight);
  // Smaragd 1.10 (D29): projekty jsou velké karty a Přehled se roluje; na první obrazovce stačí začátek první karty (48 px)
  const dole = () => Math.min(...$$(".dlazdice a", o).map((x) => x.getBoundingClientRect().top)) + 48; // první karta (Hry nebo Projekty)
  const venku = () => dole() > mez();
  let krok = 0;
  // slít má smysl jen víc řádků; slitý řádek jde před skryté, ať nad ním nezůstane linka .radek + .radek (Design 21. 12.)
  if (venku() && k1 && plne.length > 1) { plne[0].before(k1); plne.forEach((a) => (a.hidden = true)); k1.hidden = false; krok = 1; }
  if (venku() && hl) {
    hl.hidden = true; krok = 2;
    // hláška ustoupí do souhrnu: „· offline“ nebo „· 1 věc pro Vojtu“ (D37)
    if (shM && (offline || M.hlasky.length)) shM.textContent = [offline ? "offline" : "", M.hlasky.length && osobaP !== "a" ? veciProVojtu(true) : ""].filter(Boolean).map((x) => ` · ${x}`).join("");
  }
  // nevejde se: počasí ustoupí, stav Minie zůstane
  if (shZ && sh.scrollWidth > sh.clientWidth + 1) shZ.textContent = shZ.dataset.text.split(" · ")[0];
  document.body.dataset.krok = krok;
  document.body.dataset.dlazdiceDole = Math.round(dole());
}

// ---------- Úkoly ----------
function radekCteni(p, prosle) {
  const vpravo = [p.cas || "", p.termin ? datumCz(p.termin) : ""].filter(Boolean).join(" ");
  const nad = p.nad ? `<span class="slabe"> · ${esc(p.nad)}</span>` : "";
  return `<div class="radek${prosle ? " prosle" : ""}"><span>${odkazy(p.text)}${nad}</span><span class="vpravo">${esc(vpravo)}</span></div>`;
}
// Skupina seznamu (Smaragd Seznam): .oddil + karta. Víc než 15 řádků: prvních 10 a zbytek sbalený v „Dalších n“.
// Sbalená skupina může nést dovětek k počtu („ · 2 po termínu“), aby termín ve sbalené skupině nezapadl.
function skupina(nazev, klic0, radky, sbalit = false, dovetek = "") {
  const pocet = radky.length, klic = esc(klic0); if (!pocet) return "";
  const obsah = pocet > 15 && !sbalit ? radky.slice(0, 10).join("") + `<details data-klic="${klic}-dalsi"><summary>Dalších ${pocet - 10}</summary>${radky.slice(10).join("")}</details>` : radky.join("");
  if (sbalit) return `<section id="${klic}"><div class="karta"><details data-klic="${klic}"><summary data-nazev="${esc(nazev)}" data-dovetek="${esc(dovetek)}">${esc(nazev)} (${pocet})${esc(dovetek)}</summary>${obsah}</details></div></section>`;
  return `<section id="${klic}"><h3 class="oddil" data-nazev="${esc(nazev)}">${esc(nazev)} (${pocet})</h3><div class="karta">${obsah}</div></section>`;
}
const skCteni = (pol, nazev, klic, prosle = false, sbalit = false, dovetek = "") => skupina(nazev, klic, pol.map((p) => (M.zapis ? radekPripominka(p, prosle || !!p.prosle) : radekCteni(p, prosle || !!p.prosle))), sbalit, dovetek);
const poTerminu = (pol) => { const k = pol.filter((p) => p.prosle).length; return k ? ` · ${k} po termínu` : ""; };

// ---------- Featura 1: řádek sdílené Připomínky k odškrtnutí (Smaragd .ukol s .na-dva-radky) ----------
// Bez id (položka z kalendáře, starší export) je zaškrtávátko vypnuté, aby v jednom seznamu byl jeden typ řádku.
function radekPripominka(p, prosle) {
  const nazev = (p.nad ? `${p.nad} › ` : "") + p.text;
  const kdy = [p.cas || "", p.termin ? datumCz(p.termin) : ""].filter(Boolean).join(" ");
  const stitek = p.zapisuji ? ' <span class="stitek"><span class="tecka"></span>zapisuji</span>' : prosle ? ' <span class="stitek pozor">po termínu</span>' : "";
  const al = [nazev, prosle ? "po termínu" : "", kdy, p.zapisuji ? "zapisuji" : "", p.zamceno ? "opakovaná, odškrtni v Připomínkách" : p.id ? "" : p.kalendar ? "z kalendáře" : "jen ke čtení"].filter(Boolean).join(", ");
  const vyp = !p.id ? ` disabled data-vypnuto="${p.kalendar ? "kalendar" : "bez-id"}"` : p.zamceno ? ' disabled data-vypnuto="opakovana"' : offline ? ' disabled data-vypnuto="offline"' : "";
  // Smaragd 2.4.1 (D33): zaškrtávátko v label.zaskrt (dotyk 44 px), text úkolu je samostatné tlačítko, které otevře list akcí
  const text = `<span class="na-dva-radky">${esc(nazev)}${kdy ? `<span class="slabe"> · ${esc(kdy)}</span>` : ""}${stitek}</span>`;
  return `<div class="ukol"><label class="zaskrt"><input type="checkbox"${p.id ? ` data-pripominka="${esc(p.id)}"` : ""}${vyp} aria-label="Hotovo: ${esc(al)}"></label>`
    + (p.id ? `<button type="button" aria-haspopup="dialog" data-akce-ukolu="${esc(p.id)}">${text}</button>` : text) + `</div>`;
}
// Popisek pod nadpisem (FEATURY 1.3): čas exportu, čekající změny, nebo varování, že se export neobnovuje (starší než 1 h).
function popisekPripominek(zacatek = "Ze sdílených Připomínek") {
  const z = zacatek ? `${zacatek} · ` : "";
  if (M.cekaZapis) return `${z}${mnozne(M.cekaZapis, "změna se zapisuje", "změny se zapisují", "změn se zapisuje")}`;
  const c = D.pripominky_cas || "", cas = casZ(c);
  const t = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(c), n = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(D.ted || "");
  const stari = t && n ? (new Date(+n[1], n[2] - 1, +n[3], +n[4], +n[5]) - new Date(+t[1], t[2] - 1, +t[3], +t[4], +t[5])) / 6e4 : 0;
  if (stari > 60) return `${zacatek} <span class="stitek pozor">stav z ${cas} · Připomínky se neobnovují</span>`;
  return `${zacatek}${cas ? `${zacatek ? " · " : ""}stav z ${cas}` : ""}`;
}
function hlaskyZapisu(seznamy) {
  return M.chybyZapisu.filter((p) => seznamy.includes(p.seznam)).map((p) => `<div class="hlaska pozor" role="status">${ik("pozor")}<span>${esc(p.text)} se nepodařilo odškrtnout v Připomínkách. `
    + (p.znovu ? "Zkusím to znovu za 15 minut, nebo to odškrtni v Připomínkách." : "Odškrtni to prosím v Připomínkách.") + "</span></div>").join("");
}

function panelDoma() {
  const h2 = '<h2 data-panel-nadpis>Doma <span class="osoba oba">oba</span></h2>';
  if (nacitani) return h2 + kostraKarta("Po termínu", "dnes", 2) + kostraKarta("Tento týden", "kalendar", 3);
  if (M.chyby.has("pripominky")) return h2 + karta_chyba("chyba", "Doma", "Připomínky se nenačetly. Úkoly pro Vojtu jsou v pořádku");
  const dm = M.doma, kal = skupinaKalendar();
  if (!M.pocetDoma && M.zapis) return h2 + `<p class="slabe">${popisekPripominek()}</p>` + hlaskyZapisu(["Domácí práce", "Opravit"]) + obrazovkaStav("hotovo", "Doma nic nečeká.", "Užij si to.", { akce: "", sloupec: false }) + kal;
  if (!M.pocetDoma) return h2 + obrazovkaStav("hotovo", "Doma je hotovo.", "Nové věci přibudou z Připomínek každé ráno v 7:00.", { akce: "", sloupec: false }) + kal;
  const c = casZ(String(D.export_cas || "").replace(" ", "T"));
  const pod = M.zapis ? `<p class="slabe">${popisekPripominek()}</p>` + hlaskyZapisu(["Domácí práce", "Opravit"])
    : `<p class="slabe">Z Připomínek, jen ke čtení · odškrtni v Připomínkách${c ? ` · stav z ${c}` : ""}</p>`;
  return h2 + pod
    + skCteni(dm.proslo, "Po termínu", "ukoly-proslo", true) + skCteni(dm.dnes, "Dnes", "ukoly-dnes") + kal
    + skCteni(dm.tyden, "Tento týden", "ukoly-tyden") + skCteni(dm.opravit, "Opravit", "ukoly-opravit")
    + skCteni(dm.pozdeji, "Později", "ukoly-pozdeji", false, true);
}

function panelVojta() {
  const h2 = '<h2 data-panel-nadpis>Pro Vojtu <span class="osoba" aria-label="Vojta">V</span></h2>';
  if (nacitani) return h2 + kostraKarta("U Macu", "ukol", 4);
  if (M.chyby.has("ukoly")) return h2 + karta_chyba("chyba", "Pro Vojtu", "Úkoly pro Vojtu se nenačetly. Doma je v pořádku");
  let h = "";
  if (!M.otevrene.length) h = obrazovkaStav("hotovo", "Nic nečeká.", "Všechny úkoly pro Vojtu jsou hotové.", { akce: "", sloupec: false });
  M.skupiny.forEach(([n, uu], i) => {
    // poslední skupina sbalená; při víc než 15 otevřených úkolech otevřená jen 1. skupina (sekce do 2 obrazovek)
    const sbal = i > 0 && (M.otevrene.length > 15 || (i === M.skupiny.length - 1 && M.skupiny.length > 2));
    h += skupina(n, `vojta-${i}`, uu.map((u) => ukolRadek(u, false)), sbal);
  });
  h += skupina("Hotovo", "vojta-hotovo", M.hotove.map((u) => ukolRadek(u, false)), true);
  return h2 + h;
}

function obrazovkaUkoly() {
  const pod = nacitani ? "" : [M.chyby.has("pripominky") ? "" : `Doma ${M.pocetDoma}`, M.chyby.has("ukoly") ? "" : `Pro Vojtu ${M.otevrene.length}`].filter(Boolean).join(" · ");
  return hlavicka("Úkoly · Doma", pod, { idH1: "ukoly-nadpis" }) + offlineBlok()
    + '<div class="prepinac" role="group" aria-label="Seznam" data-prepinac><button type="button" data-volba="doma" aria-pressed="true">Doma</button><button type="button" data-volba="vojta" aria-pressed="false">Pro Vojtu</button></div>'
    + `<div class="mrizka"><div data-panel="doma">${panelDoma()}</div><div data-panel="vojta">${panelVojta()}</div></div>`;
}

// Na kompaktní volba Doma · Pro Vojtu (pamatuje se na zařízení, výchozí Doma), od 600 px oba panely vedle sebe
const siroke = () => matchMedia("(min-width: 600px)").matches;
function volba(k, uloz) {
  const o = $('[data-obrazovka="ukoly"]'), s = siroke();
  const pr = $("[data-prepinac]", o); if (!pr) return;
  pr.hidden = s;
  $$("[data-volba]", o).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.volba === k)));
  $$("[data-panel]", o).forEach((p) => (p.hidden = !s && p.dataset.panel !== k));
  $$("[data-panel-nadpis]", o).forEach((h) => (h.hidden = !s));
  $("#ukoly-nadpis").textContent = s ? "Úkoly" : k === "vojta" ? "Úkoly · Pro Vojtu" : "Úkoly · Doma";
  volba.k = k;
  if (uloz) try { localStorage.setItem("domov-ukoly", k); } catch (e) { /* soukromé okno */ }
}

// ---------- Nákupy ----------
// Pole „Přidat na nákup“ (FEATURY 2.3): .pole s popiskem nad polem, Enter nebo ikonové tlačítko plus.
// Šablona Seznam (Smaragd 1.5): .pole s popiskem nad polem, v něm form.pole-akce (pole a ikonové plus na jednom řádku).
function polePridat() {
  if (!M.pridat) return "";
  const vyp = offline ? " disabled" : "", prazdne = !pridavam.trim() || offline ? " disabled" : "";
  return '<div class="pole" data-pridat-pole><span id="pridat-popisek">Přidat na nákup</span>'
    + `<form class="pole-akce" data-pridat novalidate><input type="text" data-pridat-text aria-labelledby="pridat-popisek" placeholder="Co došlo? Třeba mléko" maxlength="80" autocomplete="off" enterkeyhint="send"${vyp} value="${esc(pridavam)}">`
    + `<button class="tlacitko ikonove" type="submit" aria-label="Přidat"${prazdne}>${ik("plus")}</button></form>`
    + (offline ? "<small>Přidat jde, až bude Domov spojený s Macem.</small>" : "") + "</div>";
}
function hlaskyPridani() {
  return (M.chybyPridani || []).map((x) => `<div class="hlaska pozor" role="status">${ik("pozor")}<span>${esc(velke(x.text))} se nepodařilo zapsat do Připomínek. `
    + (x.znovu ? "Zkusím to znovu za 15 minut." : "Zapiš to prosím do Připomínek.") + "</span></div>").join("");
}
function skupinaPridane() {
  return skupina("Právě přidané", "nakupy-pridane", (M.pridane || []).map((x) => `<label class="ukol"><input type="checkbox" disabled data-vypnuto="pridano" aria-label="${esc(x.text)}, zapisuji">`
    + `<span class="na-dva-radky">${esc(x.text)} <span class="stitek"><span class="tecka"></span>zapisuji</span></span></label>`));
}
function obrazovkaNakupy() {
  let pod = "", telo;
  if (nacitani) telo = '<p class="slabe"><span class="kostra kratka"></span></p>' + kostraKarta("Nákupy", "nakupy", 5);
  else if (M.chyby.has("pripominky")) { pod = "z Připomínek"; telo = obrazovkaStav("chyba", "Nákupní seznam se nenačetl", "Zkusím to znovu při obnovení. Seznam máš i v Připomínkách.", { cas: naposledy() }); }
  else if (!M.pocetNakupyVse) {
    pod = "z Připomínek";
    const nahore = M.pridat ? hlaskyPridani() + polePridat() : "";
    telo = (nahore ? vlevo(`<div class="vlevo">${nahore}</div>`) : "") + (M.pridane && M.pridane.length ? `<div class="mrizka">${skupinaPridane()}</div>` : "")
      + obrazovkaStav("nakupy", "Nic nechybí.", M.pridat ? "Co dojde, napiš do pole nahoře." : "Co dopíšeš do seznamu Nákupy v Připomínkách, objeví se tu ráno.", { akce: "" });
  }
  else {
    const n = M.nakupy, c = casZ(String(D.export_cas || "").replace(" ", "T"));
    pod = M.zapis ? `${mnozne(M.pocetNakupy, "položka", "položky", "položek")} ${popisekPripominek("").replace(/^(?! )/, "· ")}`
      : `${mnozne(M.pocetNakupy, "položka", "položky", "položek")} · jen ke čtení${c ? ` · stav z ${c}` : ""}`;
    const hledat = M.pocetNakupyVse >= 50 ? '<label class="pole"><span>Hledat v nákupech</span><input type="search" placeholder="např. kapesníky" data-hledat autocomplete="off"></label>' : "";
    const poz = M.pocetNakupy ? "" : '<p class="slabe">Do obchodu teď nic nechybí.</p>';
    const chz = (M.zapis ? hlaskyZapisu(["Nákupy"]) : "") + hlaskyPridani(), pp = polePridat();
    telo = (poz || hledat || chz || pp ? vlevo(`<div class="vlevo">${chz}${poz}${hledat}${pp}</div>`) : "") + '<div class="mrizka"><div data-skupiny>'
      + skupinaPridane() + skCteni(n.obchod, "Do obchodu", "nakupy-obchod")
      + skCteni(n.svatba, "Svatba", "nakupy-svatba", false, true, poTerminu(n.svatba)) + skCteni(n.ostatni, "Ostatní", "nakupy-ostatni", false, true, poTerminu(n.ostatni))
      + '</div></div><div class="mrizka" data-nic hidden><div class="karta vlevo"><div class="prazdne" role="status"><b>Nic takového v seznamu není.</b>Zkus jiné slovo.</div></div></div>';
  }
  const ro = !nacitani && rohlikText();
  const kRo = ro ? `<div class="mrizka"><section class="karta"><h2>${ik("nakupy")}Rohlík</h2><div class="radek"><span>${esc(velke(ro.hlavni))}${ro.pod ? `<span class="slabe"> · ${esc(ro.pod)}</span>` : ""}</span></div></section></div>` : "";
  return hlavicka("Nákupy", pod) + offlineBlok() + kRo + telo;
}
function filtruj() {
  const o = $('[data-obrazovka="nakupy"]'), pole = $("[data-hledat]", o); if (!pole) return;
  const q = (hledano = pole.value).trim().toLowerCase(); let n = 0;
  $$("[data-skupiny] .radek, [data-skupiny] .ukol", o).forEach((r) => { const v = !q || r.textContent.toLowerCase().includes(q); r.hidden = !v; n += v; });
  $$("[data-skupiny] section", o).forEach((s) => {
    const k = $$(".radek, .ukol", s).filter((r) => !r.hidden).length, h = $("h3[data-nazev], summary[data-nazev]", s);
    s.hidden = !!q && !k;
    if (h) h.textContent = `${h.dataset.nazev} (${q ? k : $$(".radek, .ukol", s).length})${q ? "" : h.dataset.dovetek || ""}`;
  });
  $$("[data-skupiny] details", o).forEach((x) => {
    // hledání otevře sbalenou skupinu; po smazání dotazu se vrátí, jak byla
    if (q) { if (!x.hasAttribute("data-pred")) x.setAttribute("data-pred", x.open ? "1" : "0"); x.open = true; }
    else if (x.hasAttribute("data-pred")) { x.open = x.getAttribute("data-pred") === "1"; x.removeAttribute("data-pred"); }
    const su = $(":scope > summary", x); if (su && x.dataset.klic.endsWith("-dalsi")) su.hidden = !!q;
  });
  $("[data-nic]", o).hidden = n > 0;
}

// ---------- Projekty ----------
const PROJ = { "knizni-nakupy": "Knihy", "lego-hlidac": "LEGO", rodokmen: "Rodokmen Bruků", "rodokmen-fucik": "Rodokmen Fučíků", "dum-puchlovice": "Puchlovice", "dum-vendryne": "Vendryně 573", domacnost: "Návody k domu", tovarna: "Náhledy z Továrny", "design-system": "Design systém", tymy: "Týmy a agenti", "tovarna-plan": "Plán Továrny", plany: "Plány" };
function obrazovkaProjekty() {
  if (nacitani && !D) return hlavicka("Projekty", "") + kostraKarta("Projekty", "projekty", 5);
  const p = Object.fromEntries((D.projekty || []).map((x) => [x.slozka, x]));
  const k = D.knihy || {}, l = (D.lego || {}).stats || {}, mj = D.majetek || {};
  // Projekty jako velké karty stejně jako na Přehledu (Vojta 19. 12.: „nechci jen výpis“); [název, ikona, adresa, stav]
  const rady = [];
  if (p["knizni-nakupy"]) rady.push(["Knihy", "dokument", "#projekt/knizni-nakupy", stavDlazdice("Knihy")]);
  rady.push(["Soutěže", "soutez", "#souteze", stavDlazdice("Soutěže")]);
  if (p["lego-hlidac"]) rady.push(["LEGO", "cena", "#projekt/lego-hlidac", l.deals ? mnozne(l.deals, "příležitost", "příležitosti", "příležitostí") : ""]);
  if (p.rodokmen) rady.push(["Rodokmen Bruků", "rodokmen", "#projekt/rodokmen", stavDlazdice("Rodokmen Bruků")]);
  if (p["rodokmen-fucik"]) rady.push(["Rodokmen Fučíků", "rodokmen", "#projekt/rodokmen-fucik", stavDlazdice("Rodokmen Fučíků")]);
  if (p["dum-puchlovice"]) rady.push(["Budovy", "domacnost", "#projekt/dum-puchlovice", stavDlazdice("Budovy")]);
  rady.push(["Majetek", "nakupy", "#majetek", mj.polozek ? mnozne(mj.polozek, "věc", "věci", "věcí") : ""]);
  if (p.domacnost) rady.push(["Návody k domu", "nastaveni", "#projekt/domacnost", "jak na věci v domě"]);
  if (p.tymy) rady.push(["Týmy a agenti", "projekty", "#projekt/tymy", "továrny a jejich agenti"]); // diagram továren a agentů (Vojta 18. 12.)
  if (p.plany) rady.push(["Plány", "kalendar", "#projekt/plany", "hlavní plán a plány oblastí"]); // nahrazuje Plán Továrny (Vojta 19. 12.)
  if (p.tovarna) rady.push(["Náhledy z Továrny", "hra", "#projekt/tovarna", "návrhy a hry k prohlédnutí"]);
  if (p["design-system"]) rady.push(["Design systém", "upravit", "#projekt/design-system", stavDlazdice("Design systém")]);
  const karty = rady.map(([n, i, u, st]) => `<a href="${u}"${n === "Budovy" ? listBudov() : ""}${st ? ` aria-label="${n}, ${esc(st)}"` : ""}>${ik(i)}<b class="na-radek">${n}</b>${st ? `<span>${esc(st)}</span>` : ""}</a>`);
  // Smaragd 1.4/1.10: dva .dlazdice.male v .mrizka (na kompaktní pod sebou, od 600 px dva sloupce)
  const pul = Math.ceil(karty.length / 2);
  const upoz = M.hlasky.length;
  const stav = "Stav Minie" + `<span class="slabe"> · ${upoz ? mnozne(upoz, "upozornění", "upozornění", "upozornění") : "vše běží"}</span>`;
  return hlavicka("Projekty", mnozne(rady.length, "projekt", "projekty", "projektů")) + offlineBlok()
    + `<div class="mrizka"><nav class="dlazdice male" aria-label="Projekty">${karty.slice(0, pul).join("")}</nav>`
    + `<nav class="dlazdice male" aria-label="Projekty, další">${karty.slice(pul).join("")}</nav></div>`
    + `<div class="mrizka"><section><h2 class="oddil">Minie</h2><div class="karta"><a class="radek" href="#minie"><span class="na-radek">${stav}</span>${ik("dal")}</a></div></section></div>`;
}

// ---------- Soutěže (úroveň 2, Detail) ----------
function mdJednoduse(t) {
  const out = []; let seznam = false;
  for (const r of String(t).split("\n")) {
    if (r.startsWith("SOUHRN:")) continue;
    const x = odkazy(cisty(r));
    if (/^\s*([-*]|\d+\.)\s/.test(r)) { if (!seznam) { out.push("<ul>"); seznam = true; } out.push("<li>" + x.replace(/^([-*]|\d+\.)\s*/, "") + "</li>"); continue; }
    if (seznam) { out.push("</ul>"); seznam = false; }
    if (x) out.push(/^#+\s/.test(r) ? `<h3>${x.replace(/^#+\s*/, "")}</h3>` : `<p>${x}</p>`);
  }
  if (seznam) out.push("</ul>");
  return '<div class="md">' + out.join("") + "</div>";
}
// ---------- Featura 3 a 5: Soutěže, co je na tobě (Na vás) a výhry k uplatnění ----------
// Data: souteze_ukony (stav/souteze-ukony.json od relace Soutěže, server už vyřadí prošlé a nahlášené a zúží kdo)
// a souteze_stat.vyhry[] s poli id, termin, akce (skripty/souteze_statistiky.py). Appka nic z volného textu neparsuje.
// Odesláno / Vynechat / Uplatněno jde přes POST /api/souteze do data/souteze-hlaseni.jsonl, do trackeru to přepíše relace.
const SOUT_MISTNI = new Map(); // `${id}|${kdo}` → {stav, t}: nahlášeno z tohoto zařízení, dokud to nepotvrdí /api/prehled
const OSLOVENI = { A: "Aničko", V: "Vojto" };
const TYP_UKONU = { email: "e-mailem", chrome: "odeslat u počítače", odkaz: "na webu" };
const ISO_CAS = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/;
const skrytoMistne = (id, kdo) => { const x = SOUT_MISTNI.get(`${id}|${kdo}`); return !!x && x.stav !== "vratit"; };
function pripravSouteze(d, m) {
  const u = d.souteze_ukony;
  m.ukony = null;
  if (u && typeof u === "object" && Array.isArray(u.ukony)) {
    const na = { A: [], V: [] };
    for (const x of u.ukony) {
      const c = x && ISO_CAS.exec(String(x.do || ""));
      if (!c || !x.id || !TYP_UKONU[x.typ]) continue;
      const kdy = new Date(+c[1], c[2] - 1, +c[3], +(c[4] || 23), +(c[5] || 59));
      for (const k of Array.isArray(x.kdo) ? x.kdo : []) if (na[k] && !skrytoMistne(x.id, k)) na[k].push({ ...x, kdy });
    }
    for (const k in na) na[k].sort((a, b) => a.kdy - b.kdy);
    // Data starší než dnešní ráno (FEATURY 3.3): čas souboru před dneškem 5:00
    const c = ISO_CAS.exec(String(u.cas || ""));
    const cas = c ? new Date(+c[1], c[2] - 1, +c[3], +(c[4] || 0), +(c[5] || 0)) : null;
    m.ukony = { A: na.A, V: na.V, stary: !cas || cas < new Date(+m.ted + 5 * 36e5) };
  }
  // Featura 5: jen výhry s termínem (pevný tvar ze skriptu), bez nahlášených, nejbližší nahoře, prošlé 7 dní „propadlo?“
  const upl = new Set(Array.isArray(d.souteze_uplatnene) ? d.souteze_uplatnene : []);
  const s = d.souteze_stat && typeof d.souteze_stat === "object" ? d.souteze_stat : {};
  m.kUplatneni = [];
  for (const v of Array.isArray(s.vyhry) ? s.vyhry : []) {
    const c = v && /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v.termin || ""));
    if (!c || !v.id || (v.akce !== "uplatnit" && v.akce !== "vyzvednout") || upl.has(v.id) || skrytoMistne(v.id, v.kdo)) continue;
    const t = den0(+c[1], +c[2], +c[3]), r = Math.round((t - m.ted) / 864e5);
    if (r >= -7) m.kUplatneni.push({ ...v, kdo: v.kdo === "A" ? "A" : "V", t, r });
  }
  m.kUplatneni.sort((a, b) => a.t - b.t);
  m.vyhryDnes = m.kUplatneni.filter((v) => v.r === 0);
}
const AKCE_VYHRY = { uplatnit: "Uplatnit", vyzvednout: "Vyzvednout" };
const vyhraKratce = (v) => `${v.kdo}: ${AKCE_VYHRY[v.akce]} ${cisty(v.nazev)}`;
// Řádek-odkaz: text, termín v .vpravo a šipka dal jako přímé dítě (Smaragd 1.5, .radek > .vpravo má margin-left: auto)
const vpravoDal = (h) => `<span class="vpravo">${h}</span>${ik("dal")}`; // Smaragd 1.5: a.radek, .vpravo před šipkou, šipka přímé dítě
function terminUkonu(x) {
  const dnes = x.kdy.toDateString() === M.ted.toDateString(), hm = casT(x.kdy);
  if (dnes) return `<span class="stitek pozor">${hm === "23:59" ? "do půlnoci" : `do ${hm}`}</span>`;
  return `do ${x.kdy.getDate()}. ${x.kdy.getMonth() + 1}.`;
}
function terminVyhry(v) {
  if (v.r < 0) return '<span class="stitek chyba">propadlo?</span>';
  if (v.r <= 3) return `<span class="stitek pozor">${v.r === 0 ? "dnes" : v.r === 1 ? "zítra" : `za ${v.r} dny`}</span>`;
  return `${v.akce === "uplatnit" ? "do " : ""}${v.t.getDate()}. ${v.t.getMonth() + 1}.`;
}
const radekUkonu = (x, k) => `<a class="radek" href="#souteze" role="button" data-ukon="${esc(x.id)}" data-kdo="${k}"><span class="na-dva-radky">${esc(cisty(x.nazev))}<span class="slabe"> · ${TYP_UKONU[x.typ]}</span></span>${vpravoDal(terminUkonu(x))}</a>`;
function blokNaVas() {
  const u = M.ukony; if (!u) return ""; // bez souboru blok není (obrazovka jako po přestavbě A)
  const n = (u.A.length ? 1 : 0) + (u.V.length ? 1 : 0);
  // Smaragd: náhledový seznam 3 položky + Všechny (list zespodu, řádky v něm otevřou úkon stejně jako v kartě)
  const vsechny = (k) => {
    const p = u[k].length; if (p <= 3) return "";
    LISTY[`na-vas-${k}`] = `<h2 id="list-nadpis">Na vás · ${OSOBA[k][1]} ${p}</h2>${u[k].map((x) => radekUkonu(x, k)).join("")}`;
    return vsechnyH2(`na-vas-${k}`, p, `Všechny úkony, ${OSOBA[k][1]}, ${p}`);
  };
  const karta = (k) => (u[k].length ? `<section class="karta${n === 1 ? " vlevo" : ""}" data-na-vas="${k}"><h2>${OSLOVENI[k]} <span class="osoba" aria-label="${OSOBA[k][1]}">${k}</span>${vsechny(k)}</h2>${u[k].slice(0, 3).map((x) => radekUkonu(x, k)).join("")}</section>` : "");
  const obsah = n ? karta("A") + karta("V") : '<div class="karta vlevo"><div class="prazdne" role="status">Na vás dnes nic nečeká.</div></div>';
  // nadpis jen v levém sloupci (.vlevo), na střední tak nic nejde přes střed okna
  return `<section data-blok="na-vas">${vlevo('<h2 class="oddil vlevo">Na vás</h2>')}`
    + (u.stary ? vlevo('<p class="slabe vlevo"><span class="stitek pozor">ze včerejška</span> · dnešní soutěže se ještě nenačetly</p>') : "")
    + `<div class="mrizka">${obsah}</div></section>`;
}
function kartaUplatneni() {
  const v = M.kUplatneni; if (!v || !v.length) return ""; // nic k uplatnění: karta se neukazuje
  const r = (x) => `<a class="radek" href="#souteze" role="button" data-vyhra="${esc(x.id)}"><span class="na-dva-radky">${osobaZnak(x.kdo)}${esc(cisty(x.nazev))}<span class="slabe"> · ${x.akce}</span></span>${vpravoDal(terminVyhry(x))}</a>`;
  LISTY.uplatnit = `<h2 id="list-nadpis">K uplatnění ${v.length}</h2>${v.map(r).join("")}`;
  const vse = v.length > 3 ? vsechnyH2("uplatnit", v.length, `Všechny výhry k uplatnění, ${v.length}`) : "";
  return `<section class="karta" data-karta="k-uplatneni"><h2>${ik("kalendar")}K uplatnění${vse}</h2>${v.slice(0, 3).map(r).join("")}</section>`;
}
// List zespodu: Napsat e-mail / Otevřít soutěž, pak Odesláno (.ukol) a Vynechat; u výhry Uplatněno
let LIST_S = null;
// List zespodu se zapisuje do historie (stejná adresa, stav {list}), takže systémové Zpět ho zavře jako první (rozbor Výzkumu 19. 12., bod 8)
function otevriList() {
  const o = $("#list"); o.hidden = false;
  if (!(history.state && history.state.list)) history.pushState({ list: 1 }, "", location.href);
}
function otevriListSouteze(h, polozka, odkud) {
  const o = $("#list");
  $(".list", o).innerHTML = h + '<div class="akce-dole"><button class="tlacitko plne" type="button" data-zavrit>Zavřít</button></div>';
  otevriList(); o.dataset.z = ""; LIST_S = { ...polozka, odkud };
  $("[data-zavrit]", o).focus();
}
function listUkonu(x, k) {
  const r = (n, h) => `<div class="radek"><span class="slabe">${n}</span><span>${h}</span></div>`;
  let h = `<h2 id="list-nadpis">${esc(cisty(x.nazev))}</h2>` + (x.co ? `<p>${esc(cisty(x.co))}</p>` : "");
  if (x.typ === "email") {
    const mailto = `mailto:${x.komu}?subject=${encodeURIComponent(x.predmet || "")}&body=${encodeURIComponent(x.odpoved || "")}`;
    h += r("Komu", zlom(x.komu)) + r("Předmět", esc(x.predmet || "")) + r("Odpověď", zlom(x.odpoved || ""))
      + `<div class="tlacitka"><a class="tlacitko hlavni" href="${esc(mailto)}">Napsat e-mail</a></div>`
      // Anička posílá ze svého Gmailu, soutěžní účet vbruk je Vojtův (FEATURY 3.6, Kritik)
      + `<p class="slabe">${k === "A" ? "Odešli ze svého Gmailu." : "Odešli ze soutěžního Gmailu."}</p>`;
  } else if (x.typ === "chrome") h += "<p>Soutěž je připravená na počítači doma, stačí ji tam odeslat. Z mobilu to nejde.</p>";
  else if (/^https?:\/\//.test(x.odkaz || "")) h += `<div class="tlacitka"><a class="tlacitko" href="${esc(x.odkaz)}" target="_blank" rel="noopener noreferrer">Otevřít soutěž</a></div>`;
  const vyp = offline ? " disabled" : "";
  return h + `<label class="ukol"><input type="checkbox" data-sout-stav="odeslano"${vyp}><span>Odesláno</span></label>`
    + `<div class="tlacitka"><button class="tlacitko jemne" type="button" data-sout-stav="vynechat"${vyp}>Vynechat</button></div>`;
}
function listVyhry(v) {
  const kdy = `${v.t.getDate()}. ${v.t.getMonth() + 1}. ${v.t.getFullYear()}`;
  const co = v.r < 0 ? `Termín byl ${kdy}. Jestli je výhra uplatněná, označ to.` : v.akce === "uplatnit" ? `Uplatnit do ${kdy}.` : `Vyzvednout ${kdy}.`;
  return `<h2 id="list-nadpis">${esc(cisty(v.nazev))}</h2><p>${osobaZnak(v.kdo)}${co}</p>`
    + `<label class="ukol"><input type="checkbox" data-sout-stav="uplatneno"${offline ? " disabled" : ""}><span>Uplatněno</span></label>`;
}
async function zapisSouteze(telo) {
  if (TEST && window.domovTest && window.domovTest.soutez) return window.domovTest.soutez(telo);
  const r = await fetch("/api/souteze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
  if (!r.ok) throw new Error(String(r.status));
}
async function nahlasSoutez(stav) {
  const p = LIST_S; if (!p) return;
  if (offline) { toast("Jsi offline. Označit jde, až bude Domov spojený s Macem.", "offline"); return; }
  const telo = { id: p.id, kdo: p.kdo, stav };
  try {
    await zapisSouteze(telo);
    SOUT_MISTNI.set(`${p.id}|${p.kdo}`, { stav, t: Date.now() });
    zavriList(); vykresli();
    const text = stav === "uplatneno" ? "Zapsáno · Minie to převezme do trackeru." : stav === "vynechat" ? "Vynecháno · Minie to ráno převezme." : "Zapsáno · Minie to ráno převezme do trackeru.";
    toast(text, "hotovo", { text: "Vrátit", fn: async () => {
      try { await zapisSouteze({ ...telo, stav: "vratit" }); SOUT_MISTNI.set(`${p.id}|${p.kdo}`, { stav: "vratit", t: Date.now() }); toast("Vráceno"); nacti(); }
      catch (e) { toast("Nepodařilo se vrátit, zkus to znovu.", "chyba"); }
    } });
    nacti();
  } catch (e) {
    const x = $('#list input[data-sout-stav]'); if (x) x.checked = false;
    toast("Nepodařilo se uložit, zkus to znovu.", "chyba");
  }
}
document.addEventListener("click", (ev) => {
  const t = ev.target, a = t.closest && t.closest("[data-ukon], [data-vyhra]");
  if (a && M) {
    ev.preventDefault();
    if (a.dataset.ukon) {
      const k = a.dataset.kdo, x = ((M.ukony || {})[k] || []).find((y) => y.id === a.dataset.ukon);
      if (x) otevriListSouteze(listUkonu(x, k), { id: x.id, kdo: k }, a);
    } else {
      const v = (M.kUplatneni || []).find((y) => y.id === a.dataset.vyhra);
      if (v) otevriListSouteze(listVyhry(v), { id: v.id, kdo: v.kdo }, a);
    }
    return;
  }
  const b = t.closest && t.closest("button[data-sout-stav]");
  if (b) nahlasSoutez(b.dataset.soutStav);
});
document.addEventListener("change", (ev) => {
  const x = ev.target.closest && ev.target.closest("input[data-sout-stav]");
  if (x && x.checked) nahlasSoutez(x.dataset.soutStav);
});

const LISTY = {};
function obrazovkaSouteze() {
  let telo;
  if (nacitani) telo = '<div class="mrizka"><div>' + kostraKarta("Dnes", "soutez", 1) + kostraKarta("Výhry", "soutez", 3) + "</div><div>" + kostraKarta("Celkem", "cena", 2) + "</div></div>";
  else if (M.chyby.has("souteze")) telo = obrazovkaStav("chyba", "Soutěže se nenačetly", "Statistiku přepisuji každé ráno po 5:00. Zkusím to znovu při obnovení.", { cas: "Ostatní části appky jsou v pořádku" });
  else {
    const s = D.souteze_stat, c = s.celkem;
    const souhrn = cisty(String(D.souteze || "").split("\n")[0].replace("SOUHRN:", ""));
    const odp = souhrn ? souhrn[0].toUpperCase() + souhrn.slice(1) : "Dnes se nehrálo";
    const vyhry = [...(s.vyhry || [])].sort((a, b) => String(b.datum).localeCompare(String(a.datum)))
      .sort((a, b) => (a.stav === "uplatněno") - (b.stav === "uplatněno") || !String(a.stav).includes("dnes") - !String(b.stav).includes("dnes"));
    const rv = (v) => { const t = esc(cisty(v.nazev)); return `<div class="radek"><span>${v.stav !== "uplatněno" ? `<b>${t}</b>` : t}<span class="slabe"> · ${esc(isoCz(v.stav))}</span></span><span class="vpravo">${v.hodnota_kc ? kc(v.hodnota_kc) : ""}</span></div>`; };
    const nv = vyhry.length;
    LISTY.vyhry = `<h2 id="list-nadpis">Výhry ${nv}</h2>${vyhry.map(rv).join("")}`;
    const kVyhry = nv ? `<section class="karta"><h2>${ik("soutez")}Výhry ${nv}${nv > 3 ? vsechnyH2("vyhry", nv, `Všechny výhry, ${nv}`) : ""}</h2>${vyhry.slice(0, 3).map(rv).join("")}</section>`
      : `<section class="karta"><h2>${ik("soutez")}Výhry</h2><p class="slabe">Zatím nic. Losuje se průběžně.</p></section>`;
    const brzy = s.brzy_vysledky || [];
    const rb = (b) => `<div class="radek"><span>${esc(cisty(b.nazev))}</span><span class="vpravo">${b.kdy ? denZ(b.kdy) : ""}</span></div>`;
    LISTY.brzy = `<h2 id="list-nadpis">Brzy výsledky ${brzy.length}</h2>${brzy.map(rb).join("")}`;
    // Brzy výsledky jen v listu, v kartě Celkem řádek-odkaz s počtem (vedoucí 17. 12.)
    const kBrzy = brzy.length ? `<a class="radek" href="#souteze" role="button" data-list="brzy" aria-label="Brzy výsledky, ${brzy.length}"><span>Brzy výsledky</span>${vpravoDal(String(brzy.length))}</a>` : "";
    const os = s.osoby || {};
    const kdo = [["Vojta", os.vojta], ["Anička", os.anicka]].filter(([, o]) => o)
      .map(([jm, o]) => `<div class="radek"><span><span class="osoba" aria-label="${jm}">${jm[0]}</span> ${jm}<span class="slabe"> · hráno ${cislo(N(o.hrano))} · výhry ${N(o.vyhrano)}</span></span></div>`).join("");
    const tydny = (s.po_tydnech || []).slice(-8), mx = Math.max(1, ...tydny.map((t) => N(t.hrano)));
    const graf = tydny.map((t) => `<div class="pruh"><span>${denZ(t.tyden)}</span><span class="vpravo">hráno ${N(t.hrano)} · výhry ${N(t.vyhrano)}</span><div class="stopa"><div style="width:${Math.round((100 * N(t.hrano)) / mx)}%"></div></div></div>`).join("");
    const ces = `${String(N(c.win_rate)).replace(".", ",")}${NB}%`;
    // Featura 3 a 5: Na vás za odpovědí (vlastní mřížka, dvě karty vedle sebe), K uplatnění nad výhrami
    const naVas = blokNaVas(), hl = `<div class="hlaska" role="status">${ik("soutez")}<span>${odkazy(odp)}</span></div>`;
    telo = (naVas ? vlevo(`<div class="vlevo">${hl}</div>`) + naVas : "") + `<div class="mrizka"><div>
${naVas ? "" : hl}${kartaUplatneni()}${kVyhry}</div><div>
<section class="karta"><h2>${ik("cena")}Celkem</h2><div class="radek"><span>Získáno</span><span class="vpravo">${kc(c.ziskano_kc || 0)}</span></div>${kBrzy}<p class="slabe">Hráno ${cislo(c.hrano || 0)} · čeká na los ${cislo(c.cekame || 0)} · úspěšnost ${ces}</p></section>
<section class="karta"><details data-klic="podrobnosti"><summary>Podrobnosti</summary>${kdo ? `<h3>Kdo hraje</h3>${kdo}` : ""}${graf ? `<h3>Po týdnech</h3>${graf}` : ""}
<details data-klic="souteze-dnes"><summary aria-label="Celý dnešní přehled od Minie">Celý dnešní přehled od Minie</summary>${mdJednoduse(D.souteze || "")}</details></details></section>
${s.cas ? `<p class="slabe">Data z ${denZ(s.cas)} ${casZ(s.cas)}</p>` : ""}</div></div>`;
  }
  return hlavickaPod("Soutěže") + offlineBlok() + telo;
}

// ---------- Majetek (úroveň 2, Seznam) ----------
function obrazovkaMajetek() {
  const mj = (D && D.majetek) || {};
  let pod = "", telo;
  if (nacitani) { pod = '<span class="kostra kratka"></span>'; telo = kostraKarta("K ověření", "info", 3); }
  else if (!Array.isArray(mj.kategorie)) telo = obrazovkaStav("chyba", "Majetek se nenačetl", "Soupis je v pořádku, jen se teď nepřečetl. Zkusím to znovu při obnovení.", { cas: naposledy() });
  else if (!mj.polozek) telo = obrazovkaStav("info", "Zatím nic nesepsaného.", "Majetek sepisuje Minie z fotek. Pošli jí fotku poličky a doplní ho.", { akce: "" });
  else {
    const kat = mj.kategorie.filter((k) => k.polozek);
    const overit = kat.flatMap((k) => (k.polozky || []).filter((p) => p.overit).map((p) => [k.nazev, p]));
    const rad = (p, kn = "") => `<div class="radek"><span>${esc(p.nazev)}<span class="slabe"> · ${esc(kn ? kn + " · " : "")}${esc(p.misto || "")}</span></span>`
      + (N(p.pocet) > 1 ? `<span class="vpravo">${N(p.pocet)} ks</span>` : "") + "</div>";
    pod = `${mnozne(mj.polozek, "věc", "věci", "věcí")} · ${mj.k_overeni != null ? N(mj.k_overeni) : overit.length} k ověření${mj.aktualizovano ? ` · stav z ${denZ(mj.aktualizovano)}` : ""}`;
    telo = '<div class="mrizka">' + skupina("K ověření", "majetek-overit", overit.map(([kn, p]) => rad(p, kn)))
      + (mj.navrhy_prodeje && mj.navrhy_prodeje.length ? skupina("Návrhy prodeje", "majetek-prodej", mj.navrhy_prodeje.map((x) => `<div class="radek"><span>${esc(cisty(typeof x === "object" ? x.nazev || JSON.stringify(x) : x))}</span></div>`)) : "")
      + kat.map((k) => skupina(k.nazev, "majetek-" + k.kategorie, (k.polozky || []).map((p) => rad(p)), true)).join("") + "</div>";
  }
  return hlavickaPod("Majetek") + offlineBlok() + (pod ? vlevo(`<p class="slabe vlevo">${pod}</p>`) : "") + telo;
}

// ---------- Stav Minie (úroveň 2, Detail) ----------
const STAV = { ok: ["ok", "běží"], pozor: ["pozor", "pozor"], chyba: ["chyba", "chyba"], ceka: ["", "čeká na 1. běh"], vypnuto: ["", "vypnuto"] };
// Tempo týdne (návrh stavů od Výzkumu 19. 12.): bez AI z resetu limitu. Uplynulá část týdne proti spotřebě;
// stíháme, když spotřeba ≤ uplynulý čas + 5 bodů rezervy.
function tempo() {
  const l = D && D.rozpocet && D.rozpocet.limity; if (!l || l.tyden == null || !l.tyden_reset) return null;
  const tyden = 7 * 864e5, zbyva = l.tyden_reset * 1000 - Date.now();
  if (zbyva <= 0 || zbyva > tyden) return null;
  const uplynulo = Math.round(100 * (1 - zbyva / tyden)), spotreba = Math.round(l.tyden);
  return { uplynulo, spotreba, ok: spotreba <= uplynulo + 5 };
}
function obrazovkaMinie() {
  let telo;
  if (nacitani) telo = kostraKarta("Stav", "rutiny", 2);
  else if (!D.ulohy || typeof D.ulohy !== "object") telo = obrazovkaStav("chyba", "Stav Minie se nenačetl", "Přehled rutin se nepřečetl, Minie ale může běžet dál. Zkusím to znovu při obnovení.", { cas: naposledy() });
  else {
    const u = D.ulohy, cl = (u.claude || {}).ulohy || [], ld = (u.launchd || {}).rutiny || [];
    const kontrola = casZ(u.ted || D.ted), n = M.hlasky.length;
    const rut = !M.spatne.length ? "rutiny v pořádku" : mnozne(M.spatne.length, "rutina nedoběhla", "rutiny nedoběhly", "rutin nedoběhlo");
    const odp = !n ? `<div class="hlaska ok" role="status">${ik("hotovo")}<span>Vše běží · kontrola ${kontrola}</span></div>`
      : `<div class="hlaska pozor" role="status">${ik("pozor")}<span>${mnozne(n, "upozornění", "upozornění", "upozornění")} · ${rut} · kontrola ${kontrola}</span></div>`;
    const upoz = n ? `<section class="karta"><h2>${ik("pozor")}Co potřebuje pozornost</h2>${M.hlasky.map((t) => `<div class="radek"><span>${odkazy(t)}</span></div>`).join("")}</section>` : "";
    const lim = D.limity; // nepovinné pole: bez něj se nevykreslí nic, ani nadpis
    // Smaragd 2.4 (D38): stejná komponenta .rozpocet jako Roadmapa, jedno pásmo, čára tempa, pod tím 5h okno
    const limity = lim && typeof lim === "object" && lim.pet_hodin_zbyva != null ? (() => {
      const t = tempo(), tyd = lim.tyden_zbyva != null ? 100 - lim.tyden_zbyva : null, okno = 100 - lim.pet_hodin_zbyva;
      const veta = tyd == null ? "" : `<p class="souhrn"><b>Týden ${N(tyd)}${NB}%</b>${t ? ` · čas ${N(t.uplynulo)}${NB}% · ${t.ok ? "stíháme" : '<span class="stitek pozor">nestíháme</span>'}` : ""}</p>`
        + `<div class="pruh-tyden" aria-hidden="true"><span class="utraceno" data-pasmo="projekty" style="--p:${tyd}"></span>`
        + (t ? `<i class="tempo" style="--tempo:${t.uplynulo}"${t.uplynulo > 75 ? ' data-kraj="konec"' : t.uplynulo < 25 ? ' data-kraj="zacatek"' : ""} aria-hidden="true" data-popisek="čas ${t.uplynulo}${NB}%"></i>` : "") + "</div>";
      const doK = lim.pet_hodin_do ? ` do ${esc(lim.pet_hodin_do)}` : "";
      return `<section class="karta"><h2>${ik("rutiny")}Limity Claude</h2><div class="rozpocet">${veta}`
        + `<p class="souhrn">5h okno · zbývá ${N(lim.pet_hodin_zbyva)}${NB}%${doK}</p>`
        + `<div class="pruh-okno${okno >= 90 ? " plne" : ""}" role="img" aria-label="5h okno: použito ${okno} %, zbývá ${lim.pet_hodin_zbyva} %${doK}"><span style="--p:${okno}"></span></div></div></section>`;
    })() : "";
    // Místo „běží“ výsledek posledního běhu (rozbor Výzkumu 19. 12., bod 2): „dnes 5:09“, „selhala 0:15“, „neproběhla“
    const dnesIso = (() => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; })();
    const kdyBeh = (iso) => (String(iso).slice(0, 10) === dnesIso ? "dnes " : denZ(iso) + " ") + casZ(iso);
    const vysledek = (x) => {
      if (x.stav === "chyba") return ["chyba", x.posledni ? "selhala " + kdyBeh(x.posledni) : "selhala"];
      if (x.stav === "pozor") return ["pozor", "neproběhla"];
      if (x.stav === "ok" && x.kdy === "stále běží") return ["ok", "běží"];
      if (x.stav === "ok" && x.pozn === "Právě běží.") return ["aktivni", "právě běží"];
      if (x.stav === "ok" && x.posledni) return ["ok", kdyBeh(x.posledni)];
      return STAV[x.stav] || ["", x.stav || ""];
    };
    const poradi = { chyba: 0, pozor: 1 }, napred = (a) => [...a].sort((p, q) => (poradi[p.stav] ?? 2) - (poradi[q.stav] ?? 2));
    const rr = (x) => { const [tr, txt] = vysledek(x);
      const pozn = (x.stav === "chyba" || x.stav === "pozor") && x.pozn ? `<small class="slabe">${esc(cisty(x.pozn))}</small>` : "";
      return `<div class="radek"><span>${esc(cisty(x.nazev))}<span class="slabe"> · ${esc(x.kdy || "")}</span>${pozn}</span><span class="stitek${tr ? " " + tr : ""}"><span class="tecka"></span>${txt}</span></div>`; };
    const spatneCl = cl.filter((x) => x.stav === "chyba" || x.stav === "pozor").length, spatneLd = ld.filter((x) => x.stav === "chyba" || x.stav === "pozor").length;
    const tz = u.trezor;
    const casy = [["Připomínky", D.pripominky_cas || String(D.export_cas || "").replace(" ", "T")], ["Kalendář", (D.kalendar_tyden || {}).cas || ""], ["Soutěže", D.souteze_cas || ""],
      ["Úlohy Minie", (u.claude || {}).cas || ""], ["Majetek", (D.majetek || {}).aktualizovano || ""], ["Domov", D.ted || ""]];
    const rc = casy.filter(([, c]) => c).map(([nz, c]) => `<div class="radek"><span>${nz}</span><span class="vpravo">${denZ(c)} ${casZ(c)}</span></div>`).join("");
    telo = `<div class="mrizka"><div>${odp}${upoz}${limity}</div><div>
<section class="karta"><details data-klic="ulohy-minie"${spatneCl ? " open" : ""}><summary>Úlohy Minie (${cl.length})${spatneCl ? ` · ${spatneCl} nedoběhlo` : " · vše v pořádku"}</summary>${napred(cl).map(rr).join("")}</details></section>
<section class="karta"><details data-klic="rutiny-macu"${spatneLd ? " open" : ""}><summary>Rutiny Macu (${ld.length})${spatneLd ? ` · ${spatneLd} nedoběhlo` : " · vše v pořádku"}</summary>${napred(ld).map(rr).join("")}</details></section>
${tz ? `<section class="karta">${rr({ ...tz, nazev: "Trezor", kdy: "stále" })}</section>` : ""}
<section class="karta"><details data-klic="casy"><summary>Odkud a kdy jsou data</summary>${rc}</details></section></div></div>`;
  }
  return hlavickaPod("Stav Minie") + offlineBlok() + telo;
}

// ---------- Rozhodnutí (Vojta 26. 12.): jedna otázka na obrazovku, obrázek, varianty, poznámka ----------
// Karty plní hlavní Minie (data/karty/otazky.json), odpověď jde hned na /api/karta. Dokud ji server nepotvrdí, karta zůstává.
const vseKarty = () => (D && D.karty && D.karty.karty) || [];
const kartyCekaji = () => vseKarty().filter((k) => !k.odpoved).sort((a, b) => b.spech - a.spech);
const POZNAMKY = new Map(); // rozepsané poznámky (id → text), přežijí překreslení i Později
const R = { fronta: [], i: 0, zPrehledu: false, posila: false, chyba: "" };
function zacniRozhodnuti() {
  const c = kartyCekaji();
  R.fronta = (c.length ? c : vseKarty()).map((k) => k.id); // nic nečeká: rovnou přehled zapsaných odpovědí
  R.i = c.length ? 0 : R.fronta.length; R.zPrehledu = false; R.chyba = "";
}
function kartyFronty() { // fronta drží pořadí celého průchodu; nové karty přibudou na konec, zrušené zmizí
  const id = R.fronta[R.i], konec = R.i >= R.fronta.length, m = new Map(vseKarty().map((k) => [k.id, k]));
  R.fronta = R.fronta.filter((x) => m.has(x));
  for (const k of kartyCekaji()) if (!R.fronta.includes(k.id)) R.fronta.push(k.id);
  R.i = konec ? R.fronta.length : R.fronta.includes(id) ? R.fronta.indexOf(id) : Math.min(R.i, R.fronta.length);
  return R.fronta.map((x) => m.get(x));
}
function obrazovkaRozhodnuti() {
  const h = hlavickaPod("Rozhodnutí");
  if (nacitani) return h + vlevo(kostraKarta("Rozhodnutí", "ukol", 3));
  if (D.karty && D.karty.chyba) return h + obrazovkaStav("chyba", "Rozhodnutí se nenačetla", "Karty na Macu nejdou přečíst.");
  const q = kartyFronty();
  if (!q.length) return h + obrazovkaStav("hotovo", "Nic nečeká", "", { akce: "" });
  const stav = offline ? `<div class="hlaska" role="status">${ik("offline")}<span>Bez spojení s Macem. Odpovědět půjde po připojení.</span><button type="button" class="tlacitko" data-obnovit>Zkusit znovu</button></div>`
    : R.chyba ? `<div class="hlaska chyba" role="alert">${ik("chyba")}<span>${esc(R.chyba)}</span></div>` : "";
  if (R.i >= q.length) {
    const ceka = q.filter((k) => !k.odpoved).length;
    return h + `<div class="rozhodnuti">${stav}<section class="karta"><h2>${ceka ? `Zbývá ${ceka}` : "Hotovo"}</h2>`
      + q.map((k, i) => `<div class="radek"><span>${esc(k.otazka)}<br><b>${k.odpoved ? esc([k.odpoved.volba, k.odpoved.poznamka].filter(Boolean).join(" · ")) : "zatím ne"}</b></span>`
        + `<button type="button" class="tlacitko" data-karta-jdi="${i}" aria-label="${k.odpoved ? "Změnit" : "Odpovědět"}: ${esc(k.otazka)}">${k.odpoved ? "Změnit" : "Odpovědět"}</button></div>`).join("") + "</section></div>";
  }
  const k = q[R.i], o = k.odpoved, vyp = offline || R.posila ? " disabled" : "", pozn = POZNAMKY.get(k.id) ?? (o ? o.poznamka : "");
  return h + `<div class="rozhodnuti" data-karta="${esc(k.id)}" aria-busy="${R.posila}"><div class="vrch">`
    + (R.i || R.zPrehledu ? '<button type="button" class="tlacitko jemne" data-karta-zpet>Zpět</button>' : "<span></span>")
    + `<span class="slabe">${R.i + 1} z ${q.length}</span><button type="button" class="tlacitko jemne" data-karta-pozdeji>${R.zPrehledu || o ? "Dál" : "Později"}</button></div>${stav}`
    + `<p class="slabe">${esc(k.appka)}${k.spech ? ' <span class="stitek pozor">spěchá</span>' : ""}</p><h2 tabindex="-1" data-karta-otazka>${esc(k.otazka)}</h2>`
    + (k.obrazek ? `<button type="button" class="obr" aria-pressed="false" aria-label="Zvětšit obrázek" data-karta-obr><img src="${esc(k.obrazek)}" alt=""></button>` : "")
    + (k.proc ? `<p>${esc(k.proc)}</p>` : "")
    + `<div class="volby">${k.volby.map((v, i) => `<button type="button" class="tlacitko plne${v.d ? " hlavni" : ""}" data-karta-volba="${i}" aria-pressed="${!!o && o.volba === v.t}"${vyp}>${esc(v.t)}${v.p ? `<small>${esc(v.p)}</small>` : ""}${v.d ? "<small>doporučuju</small>" : ""}</button>`).join("")}</div>`
    + `<label class="pole"><textarea rows="2" maxlength="2000" placeholder="Jinak nebo poznámka" aria-label="Poznámka" data-karta-pozn>${esc(pozn)}</textarea></label>`
    + `<button type="button" class="tlacitko plne" data-karta-jen-pozn${vyp}${pozn.trim() ? "" : " hidden"}>Poslat jen poznámku</button>`
    + (o ? `<button type="button" class="tlacitko jemne plne" data-karta-vzit${vyp}>Vzít odpověď zpět</button>` : "") + "</div>";
}
function kresliRozhodnuti(nova = false) {
  $('[data-obrazovka="rozhodnuti"]').innerHTML = obrazovkaRozhodnuti();
  ukaz(false);
  if (nova) { scrollTo(0, 0); const f = $("[data-karta-otazka]") || $('[data-obrazovka="rozhodnuti"] h1'); if (f) f.focus({ preventScroll: true }); }
}
function jdiKarta(i, zPrehledu = false) { R.i = Math.max(0, Math.min(R.fronta.length, i)); R.zPrehledu = zPrehledu; R.chyba = ""; kresliRozhodnuti(true); }
// Obrázky karet dopředu: po jednom a každý jen jednou. Všechny naráz (3,8 MB) na slabém spojení zdržely odeslání odpovědi.
const predKarty = new Set();
let predBezi = false;
async function prednactiKarty(karty) {
  if (predBezi) return;
  predBezi = true;
  for (const k of karty) {
    if (!k.obrazek || k.odpoved || predKarty.has(k.obrazek)) continue;
    while (R.posila) await new Promise((r) => setTimeout(r, 500));
    const ok = await new Promise((r) => { const i = new Image(); i.fetchPriority = "low"; i.onload = () => r(true); i.onerror = () => r(false); i.src = k.obrazek; });
    if (!ok) break; // bez spojení to zkusí příští načtení
    predKarty.add(k.obrazek);
  }
  predBezi = false;
}
async function posliKartu(volba, zpet = false) {
  const k = vseKarty().find((x) => x.id === R.fronta[R.i]); if (!k || R.posila || offline) return;
  const poznamka = zpet ? "" : (POZNAMKY.get(k.id) ?? (k.odpoved ? k.odpoved.poznamka : "")).trim();
  R.posila = true; R.chyba = ""; $$(".rozhodnuti button:not([data-karta-obr])").forEach((b) => (b.disabled = true));
  let hotovo = false;
  try {
    const telo = JSON.stringify({ id: k.id, otazka: k.otazka, volba, poznamka, zpet });
    const posli = () => fetch("/api/karta" + (TEST ? "?test=1" : ""), { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined, body: telo });
    const r = await posli().catch(() => posli()); // slabé spojení: jednou zkusí znovu, platí poslední řádek karty
    const o = await r.json().catch(() => ({}));
    if (!r.ok || !o.ok) R.chyba = `Neodesláno: ${o.chyba || "Mac odpověděl chybou"}. Zkus to znovu.`;
    else {
      hotovo = true;
      if (TEST && window.domovTest) window.domovTest.karta(o.radek);
      const odp = zpet ? null : { volba: o.radek.volba, poznamka: o.radek.poznamka, cas: o.radek.cas };
      const z = vseKarty().find((x) => x.id === k.id); if (z) z.odpoved = odp;
      POZNAMKY.delete(k.id);
    }
  } catch (e) { // odpověď se mohla zapsat a ztratilo se jen potvrzení: zeptej se Macu, než ohlásíš chybu
    const z = await fetch("/api/karty" + (TEST ? "?test=1" : ""), { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }).then((r) => r.json()).then((d) => (d.karty || []).find((x) => x.id === k.id)).catch(() => null);
    if (z && (zpet ? !z.odpoved : z.odpoved && z.odpoved.volba === volba && z.odpoved.poznamka === poznamka)) {
      hotovo = true; POZNAMKY.delete(k.id);
      const m = vseKarty().find((x) => x.id === k.id); if (m) m.odpoved = z.odpoved;
    } else R.chyba = "Mac odpověď nepotvrdil. Zkus to znovu.";
  }
  R.posila = false;
  if (!hotovo) { kresliRozhodnuti(); nacti(); return; } // nacti pozná výpadek i změněnou otázku
  if (!zpet) { R.i = R.zPrehledu ? R.fronta.length : R.i + 1; R.zPrehledu = false; }
  if (aktualni === "rozhodnuti") kresliRozhodnuti(!zpet);
  nacti();
}
document.addEventListener("click", (ev) => {
  const t = ev.target.closest && ev.target.closest(".rozhodnuti button"); if (!t || t.disabled) return;
  const d = t.dataset, k = vseKarty().find((x) => x.id === R.fronta[R.i]);
  if ("kartaJdi" in d) jdiKarta(+d.kartaJdi, true);
  else if ("kartaZpet" in d) { if (R.zPrehledu) jdiKarta(R.fronta.length); else jdiKarta(R.i - 1); }
  else if ("kartaPozdeji" in d) jdiKarta(R.zPrehledu ? R.fronta.length : R.i + 1);
  else if ("kartaVolba" in d) posliKartu(k.volby[+d.kartaVolba].t);
  else if ("kartaJenPozn" in d) posliKartu(null);
  else if ("kartaVzit" in d) posliKartu(null, true);
  else if ("kartaObr" in d) {
    const velky = t.getAttribute("aria-pressed") !== "true", img = $("img", t), w = t.clientWidth;
    img.style.setProperty("--sirka", Math.round(Math.max(w * 1.6, Math.min(img.naturalWidth, w * 3))) + "px");
    t.setAttribute("aria-pressed", velky); t.setAttribute("aria-label", velky ? "Zmenšit obrázek" : "Zvětšit obrázek");
    if (velky) t.scrollLeft = (t.scrollWidth - w) / 2;
  }
});
document.addEventListener("input", (ev) => {
  if (!ev.target.matches("[data-karta-pozn]")) return;
  POZNAMKY.set(R.fronta[R.i], ev.target.value);
  $("[data-karta-jen-pozn]").hidden = !ev.target.value.trim();
});

// ---------- Vykreslení ----------
const OBRAZOVKY = { prehled: obrazovkaPrehled, ukoly: obrazovkaUkoly, nakupy: obrazovkaNakupy, projekty: obrazovkaProjekty,
  rozhodnuti: obrazovkaRozhodnuti, souteze: obrazovkaSouteze, majetek: obrazovkaMajetek, minie: obrazovkaMinie };
const NAZVY = { prehled: "Přehled", ukoly: "Úkoly", nakupy: "Nákupy", projekty: "Projekty", rozhodnuti: "Rozhodnutí", souteze: "Soutěže", majetek: "Majetek", minie: "Stav Minie" };
const UROVEN2 = new Set(["rozhodnuti", "souteze", "majetek", "minie", "projekt"]);

function vykresli() {
  const otevrene = new Set($$("details[open][data-klic]").map((x) => x.dataset.klic));
  const pp = $("[data-pridat-text]"), ppFokus = !!pp && document.activeElement === pp;
  const osobaFokus = !!document.activeElement && document.activeElement.matches("[data-zmenit-osobu]"); // nová data nesmí sebrat fokus
  const kp = document.activeElement && document.activeElement.matches("[data-karta-pozn]") ? document.activeElement : null; // rozepsaná poznámka
  const kpKde = kp && [R.fronta[R.i], kp.selectionStart, kp.selectionEnd], kObr = !!$('[data-karta-obr][aria-pressed="true"]') && R.fronta[R.i];
  M = D ? priprav(D) : null;
  pripravBudovy();
  for (const [id, fn] of Object.entries(OBRAZOVKY)) {
    const el = $(`[data-obrazovka="${id}"]`);
    let h;
    try { h = !D && !nacitani ? (UROVEN2.has(id) ? hlavickaPod(NAZVY[id]) : hlavicka(NAZVY[id], "", { obnovit: id === "prehled" })) + bezDat() : fn(); }
    catch (e) { console.error(id, e); h = (UROVEN2.has(id) ? hlavickaPod(NAZVY[id]) : hlavicka(NAZVY[id], "")) + vlevo(karta_chyba("chyba", NAZVY[id], "Tahle část se nenačetla. Ostatní je v pořádku.").replace('class="karta chyba"', 'class="karta chyba vlevo"')); }
    el.innerHTML = h;
  }
  $$("details[data-klic]").forEach((x) => { if (otevrene.has(x.dataset.klic)) x.open = true; });
  const pole = $("[data-hledat]"); if (pole && hledano) { pole.value = hledano; filtruj(); }
  const pp2 = $("[data-pridat-text]"); if (pp2 && ppFokus && !pp2.disabled) { pp2.focus({ preventScroll: true }); pp2.setSelectionRange(pp2.value.length, pp2.value.length); }
  const kp2 = $("[data-karta-pozn]"); if (kp2 && kpKde && kpKde[0] === R.fronta[R.i]) { kp2.focus({ preventScroll: true }); kp2.setSelectionRange(kpKde[1], kpKde[2]); }
  if (kObr && kObr === R.fronta[R.i]) { const b = $("[data-karta-obr]"); if (b) b.click(); }
  if (osobaFokus) { const r = $("[data-zmenit-osobu]"); if (r) r.focus({ preventScroll: true }); }
  ukaz(false);
}

// ---------- Navigace (hash) ----------
// Staré adresy (#/prehled, #/dnes, #/nakupy, #/domov, #/vic, #/p/projekty/…) vedou na nové, ať fungují záložky v telefonech.
function prevedStary(h) {
  const p = /^\/p\/projekty\/([^/?#]+)/.exec(h);
  if (p) return "projekt/" + p[1];
  const m = /^\/(\w+)/.exec(h);
  if (!m) return null;
  return { prehled: "prehled", dnes: "prehled", nakupy: "nakupy", hlidace: "nakupy", domov: "ukoly-doma", domacnost: "ukoly-doma", vic: "projekty", projekty: "projekty", rutiny: "minie" }[m[1]] || "prehled";
}

function ukaz(navigace = true) {
  let h = decodeURIComponent(location.hash.slice(1));
  const stary = h.startsWith("/") ? prevedStary(h) : null;
  if (stary) { history.replaceState(null, "", "#" + stary); h = stary; }
  h = h || "prehled";
  let cil = h.startsWith("ukoly") ? "ukoly" : h.startsWith("projekt/") ? "projekt" : h;
  if (!$(`[data-obrazovka="${cil}"]`) || (cil === "projekt" && !h.slice(8)) || (cil === "rozhodnuti" && osobaP === "a")) { cil = "prehled"; h = "prehled"; history.replaceState(null, "", "#prehled"); }
  const zmena = cil !== aktualni;
  if (cil === "rozhodnuti" && navigace && zmena) { zacniRozhodnuti(); $('[data-obrazovka="rozhodnuti"]').innerHTML = D || nacitani ? obrazovkaRozhodnuti() : hlavickaPod("Rozhodnutí") + bezDat(); }
  if (zmena && aktualni) POZICE[aktualni] = scrollY;
  if (UROVEN2.has(cil) && navigace && zmena) { ukaz.zpet = predchozi === "projekty" ? "projekty" : "prehled"; ukaz.delka = UROVEN2.has(aktualni) ? 0 : history.length; }
  $$("[data-obrazovka]").forEach((o) => (o.hidden = o.dataset.obrazovka !== cil));
  const sekce = UROVEN2.has(cil) ? ukaz.zpet || "projekty" : cil; // úroveň 2 svítí tam, odkud jsme přišli (Přehled nebo Projekty)
  $$(".lista a").forEach((a) => (a.dataset.cil === sekce ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  let nazev = NAZVY[cil];
  if (cil === "projekt") {
    const cesta = h.slice(8).replace(/\/+$/, ""), k = cesta.split("/")[0]; // hry: projekt/tovarna/catlight
    const hra = HRY.find((x) => x[2] === cesta);
    nazev = hra ? hra[0] : PROJ[k] || ((D && D.projekty) || []).find((x) => x.slozka === k)?.nazev || "Projekt";
    $("[data-projekt-nazev]").textContent = nazev;
    const r = $("[data-ramec]");
    // Projekt se mění přes location.replace, ne src: změna src přidá záznam do historie a gesto Zpět pak
    // v rámečku vrátí předchozí projekt pod novým nadpisem (Náhledy ukazovaly Knihy). Porovnává se skutečná adresa rámečku.
    const u = `/projekty/${cesta.split("/").map(encodeURIComponent).join("/")}/`;
    let dotaz = "";
    if (k === "tovarna" && cesta.endsWith("/mirasky-hra")) try { if (!localStorage.getItem("sit:_sit:mirasky:jazyk")) dotaz = "?lang=cs"; } catch (e) { dotaz = "?lang=cs"; }
    let kde = ""; try { kde = r.contentWindow.location.pathname; } catch (e) { /* jiný původ */ }
    if (r.dataset.k !== cesta || !kde.startsWith(u)) {
      r.dataset.k = cesta; r.title = nazev;
      try { r.contentWindow.location.replace(u + dotaz); } catch (e) { r.src = u + dotaz; }
    }
  }
  if (UROVEN2.has(cil)) {
    const kam = ukaz.zpet || "prehled";
    $$(`[data-obrazovka="${cil}"] [data-zpet]`).forEach((z) => { z.href = "#" + kam; z.setAttribute("aria-label", kam === "projekty" ? "Zpět na Projekty" : "Zpět na Přehled"); });
  }
  document.title = `${nazev} · Domov`;
  if (cil === "ukoly") {
    // Hash rozhoduje jen při navigaci; při překreslení (otočení, obnovení dat) platí poslední volba (F1)
    let k = !navigace ? volba.k : h === "ukoly-vojta" ? "vojta" : ["ukoly-dnes", "ukoly-proslo", "ukoly-doma", "ukoly-kalendar"].includes(h) ? "doma" : null;
    if (!k) try { k = localStorage.getItem("domov-ukoly"); } catch (e) { /* nic */ }
    volba(k === "vojta" ? "vojta" : "doma", false);
  }
  if (navigace) {
    const kotva = cil === "ukoly" && !["ukoly", "ukoly-vojta", "ukoly-doma"].includes(h) && document.getElementById(h);
    // Návrat z detailu vrátí obrazovku na místo, kde byla; jinak nahoru
    // Skupina vidět už na první obrazovce → zůstat nahoře (rozbor 19. 12., bod 12: Úkoly se otevíraly odscrollované)
    const dole = kotva && kotva.offsetParent && kotva.getBoundingClientRect().top + scrollY > innerHeight * 0.6;
    if (dole) kotva.scrollIntoView(); else scrollTo(0, zmena && UROVEN2.has(aktualni) && !UROVEN2.has(cil) && POZICE[cil] ? POZICE[cil] : 0);
    if (zmena && aktualni) { const h1 = $(`[data-obrazovka="${cil}"] h1`); if (h1) h1.focus({ preventScroll: true }); }
  }
  if (!UROVEN2.has(cil)) predchozi = cil;
  aktualni = cil;
  if (cil === "prehled") ustup();
}

// ---------- Toast (Smaragd 1.4: nejvýš 1 akce, Vrátit; s akcí 5 s, bez 2,6 s) ----------
function toast(text, ikona = "hotovo", akce = null) {
  const t = $("#toast");
  t.innerHTML = ik(ikona) + `<span>${esc(text)}</span>` + (akce ? `<button type="button">${esc(akce.text)}</button>` : "");
  if (akce) t.querySelector("button").onclick = () => { t.classList.remove("videt"); akce.fn(); };
  t.classList.add("videt");
  clearTimeout(toast.c);
  toast.c = setTimeout(() => t.classList.remove("videt"), akce ? 5000 : 2600);
}

// ---------- Zápis: odškrtnutí úkolu Vojty ----------
async function zapis(text, hotovo) {
  if (TEST && window.domovTest) return window.domovTest.zapis(text, hotovo);
  const r = await fetch("/api/ukol", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, hotovo }) });
  if (!r.ok) throw new Error(String(r.status));
}
function oznac(i, hotovo) {
  $$(`input[data-ukol="${i}"]`).forEach((x) => { x.checked = hotovo; x.closest(".ukol").classList.toggle("hotovo", hotovo); });
}
document.addEventListener("change", async (ev) => {
  const inp = ev.target.closest && ev.target.closest("input[data-ukol]");
  if (!inp || !D) return;
  const u = D.ukoly_vojta[+inp.dataset.ukol], hotovo = inp.checked;
  if (!u) return;
  if (offline) { inp.checked = !hotovo; toast("Jsi offline. Odškrtni, až bude spojení.", "offline"); return; }
  oznac(u.i, hotovo); // řádek zůstane přeškrtnutý na místě do dalšího obnovení
  inp.disabled = true;
  try {
    await zapis(u.text, hotovo);
    u.hotovo = hotovo;
    if (hotovo) toast("Odškrtnuto", "hotovo", { text: "Vrátit", fn: async () => {
      try { await zapis(u.text, false); u.hotovo = false; oznac(u.i, false); toast("Vráceno"); }
      catch (e) { toast("Nepodařilo se vrátit, zkus to znovu.", "chyba"); }
    } });
    else toast("Vráceno");
  } catch (e) {
    oznac(u.i, !hotovo);
    toast("Nepodařilo se uložit, zkus to znovu.", "chyba");
  }
  inp.disabled = false;
});

// ---------- Zápis: odškrtnutí sdílené Připomínky (featura 1) ----------
// Server jen přidá řádek do fronty, do Připomínek ho zapíše rutina na Macu (do 1 min, jinak do 15 min).
async function zapisPripominky(op, p) {
  const telo = { op, seznam: p.seznam, id: p.id, text: String(p.plny).slice(0, 200) };
  if (TEST && window.domovTest && window.domovTest.pripominka) return window.domovTest.pripominka(telo);
  const r = await fetch("/api/pripominka", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
  if (!r.ok) throw new Error(String(r.status));
}
async function vratitPripominku(p) {
  try {
    await zapisPripominky("vratit", p);
    MISTNI.set(p.id, { op: "vratit", stav: "ceka", t: Date.now() });
    vykresli(); toast("Vráceno · zapíšu do Připomínek."); nacti();
  } catch (e) { toast("Nepodařilo se vrátit, zkus to znovu.", "chyba"); }
}
// ---------- Smaragd 2.4 (D33): Odložit a Vrátit. Klepnutí na text úkolu otevře list zespodu. ----------
const p2c = (n) => String(n).padStart(2, "0");
const isoMin = (d) => `${d.getFullYear()}-${p2c(d.getMonth() + 1)}-${p2c(d.getDate())}T${p2c(d.getHours())}:${p2c(d.getMinutes())}`;
const kdyKratce = (d) => `${DNY[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}. ${d.getHours()}:${p2c(d.getMinutes())}`;
let AKCE_U = null;
function otevriAkceUkolu(id) {
  const p = M.pol && M.pol.get(id); if (!p) return;
  AKCE_U = p;
  const zitra = new Date(); zitra.setDate(zitra.getDate() + 1); zitra.setHours(8, 0, 0, 0);
  const tyden = new Date(); tyden.setDate(tyden.getDate() + 7); tyden.setHours(8, 0, 0, 0);
  const smi = D.pripominky_odlozit === true && !p.zamceno && !offline;
  const volba = (ikona, nazev, kdy, attr) => `<button type="button" class="radek" ${attr}>${ik(ikona)}<span>${nazev}</span>${kdy ? `<span class="vpravo">${esc(kdy)}</span>` : ""}</button>`;
  let h = `<h2 id="list-nadpis" class="na-dva-radky">${esc((p.nad ? `${p.nad} › ` : "") + p.text)}</h2>`;
  if (smi) h += volba("kalendar", "Zítra ráno", kdyKratce(zitra), `data-odlozit="${isoMin(zitra)}"`) + volba("kalendar", "Za týden", kdyKratce(tyden), `data-odlozit="${isoMin(tyden)}"`)
    + volba("kalendar", "Jiný den…", "", "data-jiny-den") + `<div data-jiny hidden><label class="pole"><span>Den</span><input type="date" data-jiny-datum min="${isoMin(new Date()).slice(0, 10)}"></label>`
    + `<div class="tlacitka"><button type="button" class="tlacitko" data-odlozit-jiny>Odložit</button></div></div>`;
  else if (!p.zamceno) h += `<p class="slabe">${offline ? "Jsi offline, odložit půjde po spojení s Macem." : "Odkládání se zapne, až ho umí rutina Připomínek na Macu."}</p>`;
  h += p.zamceno ? `<div class="radek">${ik("rutiny")}<span>Opakuje se · odškrtni v Připomínkách</span></div>` : volba("hotovo", "Hotovo", "", "data-akce-hotovo");
  const o = $("#list");
  $(".list", o).innerHTML = h + '<div class="akce-dole"><button class="tlacitko plne" type="button" data-zavrit>Zavřít</button></div>';
  otevriList(); o.dataset.z = ""; $("button", $(".list", o)).focus();
}
function otevriUkolVojty(i) {
  const u = D && D.ukoly_vojta && D.ukoly_vojta[i]; if (!u) return;
  AKCE_U = null;
  const pod = [u.kde, u.od].map(cisty).filter(Boolean).join(" · ");
  const o = $("#list"), od = (!u.hotovo && u.odpovedi) || [];
  // Odpovědi tlačítky (Vojta 21. 12.: „Ano, bez peněz a účtů“); které otázky je mají, rozhoduje server
  const volby = od.length ? `<p class="slabe">${offline ? "Jsi offline, odpovědět půjde po spojení s Macem." : "Odpověď platí jako Vojtův souhlas."}</p><div class="tlacitka">`
    + od.map((x, j) => `<button type="button" class="tlacitko" data-odpoved="${j}" data-odpoved-u="${i}"${offline ? " disabled" : ""}>${esc(x)}</button>`).join("") + "</div>" : "";
  $(".list", o).innerHTML = `<h2 id="list-nadpis" class="na-dva-radky">${esc(nazevUkolu(u.text))}</h2><p>${odkazy(cisty(u.text), zlom)}</p>${pod ? `<p class="slabe">${zlom(pod)}</p>` : ""}`
    + (u.odpoved ? `<p><b>Odpověď:</b> ${esc(u.odpoved)}</p>` : "") + volby
    + (u.hotovo || volby ? "" : `<button type="button" class="radek" data-vojta-hotovo="${i}">${ik("hotovo")}<span>Hotovo</span></button>`)
    + '<div class="akce-dole"><button class="tlacitko plne" type="button" data-zavrit>Zavřít</button></div>';
  otevriList(); o.dataset.z = ""; $("button", $(".list", o)).focus();
}
async function odpovezVojta(u, volba, zpet = false) {
  zavriList();
  try {
    const r = await fetch("/api/odpoved" + (TEST ? "?test=1" : ""), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: u.text, odpoved: volba, zpet }) });
    if (!r.ok) throw new Error(String(r.status));
    await nacti();
    if (zpet) toast("Vráceno, otázka zase čeká.");
    else toast(`Odpověď zapsaná: ${volba}`, "hotovo", { text: "Vrátit", fn: () => odpovezVojta(u, volba, true) });
  } catch (e) { toast(zpet ? "Nepodařilo se vrátit, zkus to znovu." : "Odpověď se nezapsala, zkus to znovu.", "chyba"); }
}
async function odlozUkol(p, na) {
  zavriList();
  try {
    const telo = { op: "odlozit", seznam: p.seznam, id: p.id, text: String(p.plny).slice(0, 200), na };
    const r = TEST ? { ok: true } : await fetch("/api/pripominka", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
    if (!r.ok) throw new Error(String(r.status));
    const d = new Date(na);
    toast(`Odloženo na ${DNY[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}. ${d.getHours()}:${p2c(d.getMinutes())} · zapíšu do Připomínek.`, "hotovo");
    nacti();
  } catch (e) { toast("Nepodařilo se odložit, zkus to znovu.", "chyba"); }
}
document.addEventListener("click", (ev) => {
  const t = ev.target.closest && ev.target.closest("[data-akce-ukolu]");
  if (t) { ev.stopPropagation(); otevriAkceUkolu(t.dataset.akceUkolu); return; } // bez toastu „proč vypnuto“, list to řekne sám
  const uv = ev.target.closest && ev.target.closest("[data-ukol-vojta]");
  if (uv) { ev.stopPropagation(); otevriUkolVojty(+uv.dataset.ukolVojta); return; }
  const vo = ev.target.closest && ev.target.closest("[data-odpoved]");
  if (vo) { const u = D.ukoly_vojta[+vo.dataset.odpovedU]; if (u && !vo.disabled) odpovezVojta(u, u.odpovedi[+vo.dataset.odpoved]); return; }
  const vh = ev.target.closest && ev.target.closest("[data-vojta-hotovo]");
  if (vh) {
    zavriList();
    const inp = $(`input[data-ukol="${vh.dataset.vojtaHotovo}"]`);
    if (inp && !inp.disabled) { inp.checked = true; inp.dispatchEvent(new Event("change", { bubbles: true })); }
    return;
  }
  if (!AKCE_U || $("#list").hidden) return;
  const o = ev.target.closest("[data-odlozit]"); if (o) return odlozUkol(AKCE_U, o.dataset.odlozit);
  if (ev.target.closest("[data-jiny-den]")) { const j = $("[data-jiny]"); j.hidden = false; $("[data-jiny-datum]", j).focus(); return; }
  if (ev.target.closest("[data-odlozit-jiny]")) { const v = $("[data-jiny-datum]").value; if (!v) return toast("Vyber den.", "info"); return odlozUkol(AKCE_U, `${v}T08:00`); }
  if (ev.target.closest("[data-akce-hotovo]")) {
    const p = AKCE_U; zavriList();
    const inp = $(`input[data-pripominka="${CSS.escape(p.id)}"]`);
    if (inp && !inp.disabled) { inp.checked = true; inp.dispatchEvent(new Event("change", { bubbles: true })); }
  }
}, true);
document.addEventListener("change", async (ev) => {
  const inp = ev.target.closest && ev.target.closest("input[data-pripominka]");
  if (!inp || !M || !M.pol) return;
  const p = M.pol.get(inp.dataset.pripominka);
  if (!p) return;
  if (offline) { inp.checked = false; toast("Jsi offline. Odškrtnout jde, až bude Domov spojený s Macem.", "offline"); return; }
  const r = inp.closest(".ukol");
  inp.disabled = true; r.classList.add("hotovo"); // hned přeškrtnout, pak zmizí ze skupiny
  try {
    await zapisPripominky("hotovo", p);
    MISTNI.set(p.id, { op: "hotovo", stav: "ceka", t: Date.now() });
    toast("Odškrtnuto · zapíšu do Připomínek.", "hotovo", { text: "Vrátit", fn: () => vratitPripominku(p) });
    setTimeout(() => { vykresli(); nacti(); }, 400);
  } catch (e) {
    inp.checked = false; inp.disabled = false; r.classList.remove("hotovo");
    toast("Nepodařilo se uložit, zkus to znovu.", "chyba");
  }
});

// ---------- Zápis: přidání na nákup (featura 2) ----------
// Server přidá řádek do fronty a vrátí klíč; do Připomínek › Nákupy ho zapíše rutina (do 1 min, jinak do 15 min).
async function zapisPridani(telo) {
  if (TEST && window.domovTest && window.domovTest.pridat) return window.domovTest.pridat(telo);
  const r = await fetch("/api/pripominka", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(telo) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
async function vratitPridani(klic, text) {
  try {
    await zapisPridani({ op: "zrusit", seznam: "Nákupy", klic });
    PRIDANE_MISTNI.set(klic, { text, zruseno: true, t: Date.now() });
    vykresli(); toast("Vráceno"); nacti();
  } catch (e) { toast("Nepodařilo se vrátit, zkus to znovu.", "chyba"); }
}
document.addEventListener("submit", async (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-pridat]");
  if (!f) return;
  ev.preventDefault();
  const inp = $("[data-pridat-text]", f), text = inp.value.replace(/\s+/g, " ").trim();
  if (!text || inp.disabled) return;
  if (offline) { toast("Jsi offline. Přidat jde, až bude Domov spojený s Macem.", "offline"); return; }
  if (M.nakupyNorm.has(normNakup(text))) { toast(`${velke(text)} už v Nákupech je.`, "info"); return; }
  inp.disabled = true; $("button", f).disabled = true;
  try {
    const o = await zapisPridani({ op: "pridat", seznam: "Nákupy", text });
    PRIDANE_MISTNI.set(o.klic, { text, t: Date.now() });
    pridavam = "";
    vykresli();
    const i2 = $("[data-pridat-text]"); if (i2) i2.focus({ preventScroll: true });
    toast("Přidáno do Nákupů · zapíšu do Připomínek.", "hotovo", { text: "Vrátit", fn: () => vratitPridani(o.klic, text) });
    nacti();
  } catch (e) {
    inp.disabled = false; $("button", f).disabled = false; inp.focus({ preventScroll: true });
    if (e.message === "409") toast(`${velke(text)} už v Nákupech je.`, "info");
    else toast("Nepodařilo se přidat, zkus to znovu.", "chyba");
  }
});

// ---------- Klepnutí ----------
// Vypnuté zaškrtávátko Připomínek (opakovaná, offline, z kalendáře, starší export): klepnutí na řádek řekne proč.
// Na samotném vypnutém zaškrtávátku prohlížeč click nevyšle, proto i pointerup (jen když cílem je ono).
function procVypnuto(t) {
  const vyp = t.closest && t.closest(".ukol") && $("input[data-vypnuto]:disabled", t.closest(".ukol"));
  if (!vyp) return false;
  if (offline && vyp.dataset.vypnuto === "offline") toast("Jsi offline. Odškrtnout jde, až bude Domov spojený s Macem.", "offline");
  else if (vyp.dataset.vypnuto === "opakovana") toast("Opakovanou připomínku zatím odškrtni v Připomínkách.", "info");
  else if (vyp.dataset.vypnuto === "kalendar") toast("Tohle je z kalendáře, v Domově se neodškrtává.", "info");
  else if (vyp.dataset.vypnuto === "bez-id") toast("Tohle odškrtni v Připomínkách, Domov to zatím nezná.", "info");
  else if (vyp.dataset.vypnuto === "pridano") toast("Ještě se to zapisuje do Připomínek. Odškrtnout půjde potom.", "info");
  return true;
}
document.addEventListener("pointerup", (ev) => { if (ev.target.matches && ev.target.matches("input[data-vypnuto]:disabled")) procVypnuto(ev.target); });
document.addEventListener("click", (ev) => {
  const t = ev.target;
  if (procVypnuto(t)) return;
  // Zpět v projektu: když je rámeček hlouběji než na úvodu projektu (náhled z Továrny), vrátí se na úvod projektu, ne na Projekty.
  const zp = t.closest('[data-obrazovka="projekt"] [data-zpet]');
  if (zp) {
    const r = $("[data-ramec]"), u = `/projekty/${(r.dataset.k || "").split("/").map(encodeURIComponent).join("/")}/`; // hry mají lomítko (tovarna/mirasky-hra)
    let kde = ""; try { kde = r.contentWindow.location.pathname; } catch (e) { /* jiný původ */ }
    // i když rámeček přešel do jiné složky (Plány → plán oblasti v tovarna-plan), vrátí se na úvod projektu
    if (r.dataset.k && kde && kde !== u && kde.startsWith("/projekty/")) { ev.preventDefault(); try { r.contentWindow.location.replace(u); } catch (e) { r.src = u; } return; }
  }
  // Šipka ‹ v appce: když jsme sem přišli z appky a rámeček mezitím nepřidal kroky, je to systémové Zpět (žádné skákání tam a zpět)
  const zpet = t.closest("[data-zpet]");
  if (zpet && ukaz.delka === history.length && zpet.getAttribute("href") === "#" + ukaz.zpet) { ev.preventDefault(); history.back(); return; }
  const b = t.closest("[data-volba]"); if (b) volba(b.dataset.volba, true);
  if (t.closest("[data-obnovit]")) { nacti(true); return; }
  // Výběr domu nahradí krok listu v historii, takže Zpět z projektu vede rovnou tam, odkud se list otevřel
  const bu = t.closest("[data-budova]");
  if (bu) { ev.preventDefault(); const kam = bu.getAttribute("href"); skryjList(); location.replace(kam); return; }
  const l = t.closest("[data-list]");
  if (l) { ev.preventDefault(); const o = $("#list"); $(".list", o).innerHTML = LISTY[l.dataset.list] + '<div class="akce-dole"><button class="tlacitko plne" type="button" data-zavrit>Zavřít</button></div>'; otevriList(); o.dataset.z = l.dataset.list; $("[data-zavrit]", o).focus(); return; }
  if (t.closest("[data-zavrit]") || t.matches(".list-pozadi")) zavriList();
  // Klepnutí na aktivní cíl lišty vrátí na začátek sekce
  const a = t.closest(".lista a");
  if (a && a.getAttribute("aria-current") === "page" && location.hash.slice(1) === a.dataset.cil) { ev.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); }
});
function zavriList() {
  const o = $("#list"); if (o.hidden) return;
  if (history.state && history.state.list) { history.back(); return; } // skryje ho popstate níž
  skryjList();
}
addEventListener("popstate", () => { if (!(history.state && history.state.list)) skryjList(); });
function skryjList() {
  const o = $("#list"); if (o.hidden) return;
  o.hidden = true;
  if (o.dataset.z === "osoba") { const r = $('[data-obrazovka="prehled"] [data-zmenit-osobu]'); if (r) r.focus({ preventScroll: true }); return; }
  const z = $$(`[data-list="${o.dataset.z}"]`).find((x) => x.offsetParent); if (z) z.focus();
}
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") zavriList(); });
document.addEventListener("input", (ev) => {
  if (ev.target.matches("[data-hledat]")) filtruj();
  if (ev.target.matches("[data-pridat-text]")) { // prázdný text: tlačítko vypnuté, žádná chyba
    pridavam = ev.target.value;
    const b = ev.target.form && $("button", ev.target.form); if (b) b.disabled = !pridavam.trim() || offline;
  }
});

// ---------- Načtení dat ----------
function ulozene() {
  if (TEST) return window.domovTest && window.domovTest.ulozene ? window.domovTest.ulozene() : null;
  try { const u = JSON.parse(localStorage.getItem("domov-data")); return u && u.d ? u : null; } catch (e) { return null; }
}
let klicDat = "";
async function nacti(rucne = false) {
  if (nacti.bezi) { nacti.znovu = true; return; } // zápis během načítání: po něm načíst ještě jednou
  nacti.bezi = true;
  const zacatek = Date.now();
  const ob = $("#obnovit"); if (ob) ob.classList.add("nacita");
  const byl = offline;
  try {
    let d;
    if (TEST && window.domovTest) d = await window.domovTest.ziskej();
    else { const r = await fetch("/api/prehled", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); d = await r.json(); }
    offline = false; nacitani = false; casDat = new Date();
    for (const [id, x] of MISTNI) if (x.t < zacatek) MISTNI.delete(id); // od teď stav nese fronta na serveru
    for (const [k, x] of PRIDANE_MISTNI) if (x.t < zacatek) PRIDANE_MISTNI.delete(k); // featura 2: stejně
    for (const [id, x] of SOUT_MISTNI) if (x.t < zacatek) SOUT_MISTNI.delete(id); // featura 3 a 5: stav nese server
    if (!TEST) try { localStorage.setItem("domov-data", JSON.stringify({ cas: casDat.toISOString(), d })); } catch (e) { /* plné úložiště */ }
    const klic = JSON.stringify(d, (k, v) => (k === "ted" ? undefined : v));
    if (osobaP === "v") prednactiKarty((d.karty && d.karty.karty) || []); // ať je karta vidět i bez spojení
    if (rucne || byl || klic !== klicDat || !D) { D = d; klicDat = klic; vykresli(); } else D.ted = d.ted;
    if (rucne) toast(`Aktualizováno ${casT(casDat)}`);
  } catch (e) {
    offline = true;
    if (!D) { const u = ulozene(); if (u) { D = u.d; casDat = new Date(u.cas); } }
    nacitani = false;
    vykresli();
    if (rucne) toast("Pořád offline. Zkusím to znovu za chvíli.", "offline");
  }
  const ob2 = $("#obnovit"); if (ob2) ob2.classList.remove("nacita");
  nacti.bezi = false;
  if (nacti.znovu) { nacti.znovu = false; nacti(); }
}

// ---------- Start ----------
addEventListener("hashchange", () => ukaz(true));
matchMedia("(min-width: 600px)").addEventListener("change", () => ukaz(false));
addEventListener("resize", () => { clearTimeout(ustup.r); ustup.r = setTimeout(ustup, 100); });

// Smaragd 2.0 Sklo (S6, 2.3): rolování dolů lištu zúží (popisky zůstávají), nahoru ji vrátí; po odrolování velkého nadpisu titulek ve skle nahoře
const skloTitulek = Object.assign(document.createElement("div"), { className: "sklo-titulek" });
skloTitulek.setAttribute("aria-hidden", "true"); document.body.append(skloTitulek);
let skloY = scrollY, skloCeka = false;
function skloTit() {
  const h1 = $("main:not([hidden]) .hlavicka h1");
  if (h1) skloTitulek.textContent = h1.textContent;
  skloTitulek.classList.toggle("videt", !!h1 && h1.getBoundingClientRect().bottom < 8);
}
addEventListener("scroll", () => {
  if (skloCeka) return; skloCeka = true;
  requestAnimationFrame(() => {
    const y = scrollY, h = document.documentElement;
    if (y > skloY + 4 && y > 80) h.classList.add("sklo-sbalena");
    if (y < skloY - 4 || y < 80) h.classList.remove("sklo-sbalena");
    skloY = y; skloCeka = false; skloTit();
  });
}, { passive: true });
addEventListener("hashchange", () => { document.documentElement.classList.remove("sklo-sbalena"); setTimeout(skloTit, 60); });
addEventListener("online", () => { if (offline) nacti(); });
// Otevřená appka se obnovuje sama: s čekajícím zápisem do Připomínek každých 30 s (štítek „zapisuji“ zmizí), jinak po 5 min.
setInterval(() => { if (!document.hidden && D && !TEST && (M && (M.cekaZapis || (M.pridane && M.pridane.length)) || !casDat || Date.now() - casDat > 5 * 6e4)) nacti(); }, 30000);
// Appka se vždy otevírá na Přehledu: při spuštění i po návratu, když byla aspoň 10 minut na pozadí.
let skrytaOd = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { skrytaOd = Date.now(); return; }
  if (!TEST && skrytaOd && Date.now() - skrytaOd >= 10 * 60 * 1000 && aktualni !== "prehled") location.hash = "#prehled";
  nacti();
});

async function start() {
  if (TEST) await new Promise((ok) => { const s = document.createElement("script"); s.src = "test.js"; s.onload = s.onerror = ok; document.head.appendChild(s); });
  if (!TEST && location.hash.slice(1) !== "prehled") history.replaceState(null, "", "#prehled");
  // S uloženými daty se kostra neukazuje: vykreslí se poslední data a obnoví se na místě
  const u = TEST ? null : ulozene();
  if (u) { D = u.d; casDat = new Date(u.cas); nacitani = false; klicDat = JSON.stringify(D, (k, v) => (k === "ted" ? undefined : v)); }
  vykresli();
  ukaz(true);
  nacti();
  if (document.fonts) document.fonts.ready.then(ustup);
  // Service worker jen v kořeni (ostrý Domov); v náhledu ve složce se neregistruje.
  if (!TEST && "serviceWorker" in navigator && isSecureContext && location.pathname === "/") navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
