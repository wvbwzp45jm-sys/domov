"use strict";
// Domov: rodinná appka Minie. Bez knihoven, data z /api/prehled, jediný zápis je odškrtnutí úkolu (/api/ukol).
// Vzhled: rodinný design systém Smaragd (/design-system/, pravidla v ~/minie/projekty/design-system/README.md).
// Sekce: Přehled (úvodní rozcestník) · Dnes (přehled na jednu obrazovku) · Nákupy (seznam a hlídané ceny) · Domácnost · Víc (úkoly pro Vojtu, projekty, soutěže, rutiny a spotřeba).

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NB = " "; // úzká nezlomitelná mezera (tisíce, %, Kč)
const cislo = (n) => Math.round(n).toLocaleString("cs-CZ").replace(/\s/g, NB);
const kc = (n) => n == null ? "" : cislo(n) + NB + "Kč";
const ikona = (id) => `<svg class="ikona" aria-hidden="true"><use href="/design-system/ikony.svg#${id}"/></svg>`;
const karta = (ik, nadpis, obsah, trida = "", id = "") => `<div class="karta ${trida}"${id ? ` id="${id}"` : ""}><h2>${ik ? ikona(ik) : ""}${nadpis}</h2>${obsah}</div>`;
const prazdne = (t) => `<p class="slabe">${esc(t)}</p>`;
const mnozne = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;

// Každá karta zvlášť: chyba v datech jedné karty nerozbije zbytek appky.
function bezpecne(nazev, fn) {
  try { return fn(); } catch (e) {
    console.error(nazev, e);
    return karta("chyba", esc(nazev), prazdne("Tahle část se nenačetla. Ostatní je v pořádku."), "chyba");
  }
}

// ---------- Čas a data ----------
const DNY = ["ne", "po", "út", "st", "čt", "pá", "so"];
function parsuj(s) {
  if (!s) return null;
  let m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  return null;
}
const pulnoc = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const rozdilDni = (d) => Math.round((pulnoc(d) - pulnoc(new Date())) / 864e5);
const cas = (d) => d.toLocaleTimeString("cs-CZ", { hour: "numeric", minute: "2-digit" });
// Den relativně: dnes, zítra, včera, do týdne zkratka dne, jinak 15. 12. (rok jen když není letošní).
function denCz(d) {
  if (!d) return "";
  const r = rozdilDni(d);
  if (r === 0) return "dnes";
  if (r === 1) return "zítra";
  if (r === -1) return "včera";
  if (r > 1 && r < 7) return DNY[d.getDay()];
  return `${d.getDate()}. ${d.getMonth() + 1}.` + (d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "");
}
function kdyCz(s) {
  const d = s instanceof Date ? s : parsuj(s) || (s ? new Date(s) : null);
  if (!d || isNaN(d)) return "–";
  const maCas = typeof s !== "string" || /[T ]\d{2}:\d{2}/.test(s);
  return denCz(d) + (maCas ? " " + cas(d) : "");
}

// ---------- Markdown (malý, bezpečný: nejdřív escapuje) ----------
function inline(t) {
  return t.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/([^\s<>()\/]+)[^\s<>()]*)/g, (_, pred, url, host) => { const konec = /[.,;:!?]+$/.exec(url)?.[0] || ""; url = url.slice(0, url.length - konec.length); return `${pred}<a href="${url}" target="_blank" rel="noopener noreferrer">${host.replace(/^www\./, "").replace(/[.,;:!?]+$/, "")}</a>${konec}`; });
}
function md(text) {
  const out = [];
  let seznam = false;
  for (const r of String(text || "").split("\n")) {
    const t = inline(esc(r));
    if (/^\s*[-*] /.test(r)) {
      if (!seznam) { out.push("<ul>"); seznam = true; }
      out.push(`<li>${t.replace(/^\s*[-*] /, "")}</li>`);
      continue;
    }
    if (seznam) { out.push("</ul>"); seznam = false; }
    if (/^#{1,3} /.test(r)) out.push(`<h3>${t.replace(/^#{1,3} /, "")}</h3>`);
    else if (t.trim()) out.push(`<p>${t}</p>`);
  }
  if (seznam) out.push("</ul>");
  return `<div class="md">${out.join("")}</div>`;
}

// ---------- Toast s akcí ----------
function toast(text, ik = "hotovo", akce = null) {
  const t = $("#toast");
  t.innerHTML = ikona(ik) + `<span>${esc(text)}</span>` + (akce ? `<button type="button">${esc(akce.text)}</button>` : "");
  if (akce) t.querySelector("button").onclick = () => { t.classList.remove("videt"); akce.fn(); };
  t.classList.add("videt");
  clearTimeout(toast.casovac);
  toast.casovac = setTimeout(() => t.classList.remove("videt"), akce ? 5000 : 2600);
}

// ---------- Počasí ----------
const POCASI = { Drizzle: "mrholení", Rain: "déšť", "Light Rain": "slabý déšť", "Heavy Rain": "silný déšť", Showers: "přeháňky", "Rain Showers": "přeháňky",
  Snow: "sníh", "Light Snow": "slabé sněžení", "Heavy Snow": "husté sněžení", "Snow Showers": "sněhové přeháňky", Flurries: "poletování sněhu",
  Sleet: "déšť se sněhem", "Wintry Mix": "déšť se sněhem", "Freezing Rain": "mrznoucí déšť", "Freezing Drizzle": "mrznoucí mrholení",
  Cloudy: "zataženo", Overcast: "zataženo", "Mostly Cloudy": "převážně oblačno", "Partly Cloudy": "polojasno", Clear: "jasno", Sunny: "slunečno",
  "Mostly Sunny": "převážně slunečno", "Mostly Clear": "převážně jasno", Fog: "mlha", Haze: "opar", Windy: "větrno", Breezy: "větrno",
  Thunderstorms: "bouřky", "Scattered Thunderstorms": "místy bouřky" };
function pocasiText(t) {
  if (!t || t.startsWith("CHYBA")) return "";
  const c = (re) => { const m = re.exec(t); return m ? Math.round(parseFloat(m[1].replace(",", "."))) : null; };
  const max = c(/max\s*(-?[\d,]+)/), min = c(/min\s*(-?[\d,]+)/);
  const sr = /srážky\s*([\d,]+)/.exec(t);
  const srazky = sr ? Math.round(parseFloat(sr[1].replace(",", ".")) * 100) : null; // ze zkratky je to podíl 0–1
  const slovo = (/°C\s*,\s*([A-Za-z][A-Za-z ]*?)\s*,/.exec(t.replace(/min\s*-?[\d,]+°C/, "")) || [])[1];
  const stav = slovo ? (POCASI[slovo.trim()] || "srážky") : "";
  const casti = [];
  if (max != null && min != null) casti.push(`${min}–${max}${NB}°C`);
  if (stav) casti.push(stav);
  if (srazky != null && srazky >= 20) casti.push(`srážky ${srazky}${NB}%`);
  return casti.join(" · ");
}

// ---------- Kalendář a připomínky → časová osa ----------
function kalendarPolozka(k) {
  const m = /^(.*?)\s*\[([^\]]+)\]$/.exec(k);
  let t = (m ? m[1] : k).trim(), kdy = "";
  const c = /^(\d{1,2}:\d{2})\s+/.exec(t);
  if (c) { kdy = c[1]; t = t.slice(c[0].length); }
  let osoba = "";
  const o = /^(A\+V|V|A): /.exec(t);
  if (o) { osoba = o[1] === "A+V" ? "oba" : o[1]; t = t.slice(o[0].length); }
  return { text: t, kdy, osoba };
}
const osobaHtml = (o) => o ? (o === "oba" ? `<span class="osoba oba">oba</span> ` : `<span class="osoba">${esc(o)}</span> `) : "";
const normal = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function casovaOsa(d) {
  const polozky = (d.kalendar || []).map(kalendarPolozka).map((k) => ({ ...k, poradi: 1, klic: k.kdy || "00:00" }));
  const videno = new Set(polozky.map((p) => normal(p.text)));
  for (const s of d.pripominky || []) {
    for (const p of s.polozky) {
      const dt = parsuj(p.termin);
      if (!dt && !p.proslo) continue;
      const r = dt ? rozdilDni(dt) : -1;
      if (r > 1 && !p.proslo) continue;
      if (videno.has(normal(p.text))) continue;
      videno.add(normal(p.text));
      const proslo = p.proslo || r < 0;
      polozky.push({ text: p.text, kdy: proslo ? `prošlé · ${denCz(dt)}` : denCz(dt), proslo, poradi: proslo ? 0 : r === 0 ? 1 : 2, klic: "99", seznam: s.nazev });
    }
  }
  return polozky.sort((a, b) => a.poradi - b.poradi || a.klic.localeCompare(b.klic));
}

// ---------- Úkoly pro Vojtu ----------
function ukolRadek(x, kratky = false) {
  return `<label class="ukol${x.hotovo ? " hotovo" : ""}${kratky ? " kratky" : ""}"><input type="checkbox" data-ukol="${esc(x.text)}"${x.hotovo ? " checked" : ""}><span class="ukol-text">${inline(esc(x.text))}</span><span class="slabe" title="přidáno">${esc(x.od)}</span></label>`;
}

async function ulozUkol(text, hotovo) {
  const r = await fetch("/api/ukol", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, hotovo }) });
  if (!r.ok) throw new Error(r.status);
}

document.addEventListener("change", async (e) => {
  const el = e.target;
  if (!el.matches || !el.matches("input[data-ukol]")) return;
  const text = el.dataset.ukol, hotovo = el.checked;
  el.closest(".ukol").classList.toggle("hotovo", hotovo);
  el.disabled = true;
  try {
    await ulozUkol(text, hotovo);
    toast(hotovo ? "Odškrtnuto." : "Vráceno mezi úkoly.", "hotovo", {
      text: "Vrátit", fn: async () => {
        try { await ulozUkol(text, !hotovo); toast("Vráceno."); } catch { toast("Nepodařilo se vrátit, zkus to znovu.", "chyba"); }
        nacti(true);
      } });
    setTimeout(() => nacti(true), 2500); // úkol chvíli zůstane přeškrtnutý na místě
  } catch (err) {
    el.checked = !hotovo;
    el.closest(".ukol").classList.toggle("hotovo", !hotovo);
    toast("Nepodařilo se uložit, zkus to znovu.", "chyba");
  }
  el.disabled = false;
});

// ---------- Úlohy a rutiny ----------
const STAV = { ok: "v pořádku", pozor: "pozor", chyba: "chyba", vypnuto: "vypnuto", ceka: "čeká na první běh" };
function zpozdeni(x) {
  const m = /^denně (\d{1,2}):(\d{2})$/.exec(x.kdy || "");
  if (!m || !x.posledni) return "";
  const p = new Date(x.posledni), plan = new Date(p);
  plan.setHours(+m[1], +m[2], 0, 0);
  if (plan > p) plan.setDate(plan.getDate() - 1);
  return (p - plan) / 36e5 > 3 ? cas(p) : "";
}
// Server hlásí „ok“, když úloha proběhla. Pozor je i to, když běžela mimo svůj čas nebo sama píše, že nic neudělala.
function upravUlohu(x, claude) {
  const y = { ...x };
  if (claude) y.nazev = String(y.nazev || "").replace(/\s*\([^)]*\)\s*$/, "");
  y.pozn = String(y.pozn || "").replace(/\s*\(Ollama[^)]*\)/, "");
  if (y.stav === "ok") {
    if (/neprocház|neproběh|nespustil|mimo okno|selhal|chyb/i.test(y.pozn)) y.stav = "pozor";
    else { const p = zpozdeni(y); if (p) { y.stav = "pozor"; y.pozn = (y.pozn ? y.pozn + " " : "") + `Běžela pozdě (${p}).`; } }
  }
  return y;
}
function ulohy(u) {
  if (!u) return null;
  const claude = (u.claude?.ulohy || []).map((x) => upravUlohu(x, true));
  const rutiny = (u.launchd?.rutiny || []).map((x) => upravUlohu(x, false));
  const trezor = u.trezor ? upravUlohu(u.trezor, false) : null;
  const vse = [...claude, ...rutiny, ...(trezor ? [trezor] : [])];
  return { claude, rutiny, trezor, problemy: vse.filter((x) => x.stav === "chyba" || x.stav === "pozor"), cas: u.claude?.cas, stary: u.claude?.stary, ted: u.ted, odhad: !u.launchd?.launchctl };
}
function ulohaRadek(x) {
  const casy = [`naposledy ${kdyCz(x.posledni)}`, x.dalsi ? `příště ${kdyCz(x.dalsi)}` : ""].filter(Boolean).join(" · ");
  return `<div class="uloha stav-${esc(x.stav)}"><div class="radek"><span><span class="stav-tecka"></span><b>${esc(x.nazev)}</b></span><span class="vpravo">${esc(x.kdy)}</span></div>
    <p class="slabe">${esc(STAV[x.stav] || x.stav)} · ${esc(casy)}${x.pozn ? `<br>${esc(x.pozn)}` : ""}</p></div>`;
}

// ---------- Sekce: Přehled (úvodní rozcestník) ----------
function sekcePrehled(d) {
  const u = ulohy(d.ulohy);
  const seznamy = Object.fromEntries((d.pripominky || []).map((x) => [x.nazev, x.polozky]));
  const zbyva = (d.ukoly_vojta || []).filter((x) => !x.hotovo);
  const osa = casovaOsa(d);
  const dnes = osa.filter((p) => p.poradi <= 1).length;
  const nakup = (seznamy["Nákupy"] || []).length;
  const prace = [...(seznamy["Domácí práce"] || []), ...(seznamy["Opravit"] || [])];
  const proslo = prace.filter((p) => p.proslo).length;
  const st = d.souteze_stat?.celkem;
  const poc = pocasiText(d.pocasi);
  let h = "";

  h += bezpecne("Souhrn", () => {
    const den = new Date().getHours() < 10 ? "Dobré ráno" : new Date().getHours() < 18 ? "Ahoj" : "Dobrý večer";
    return `<div class="karta zvyraznena souhrn"><img src="/design-system/znak/znak.svg" alt=""><p><b>${den}.</b> ${esc([
      zbyva.length ? `${mnozne(zbyva.length, "věc čeká", "věci čekají", "věcí čeká")} na tebe` : "nic na tebe nečeká",
      dnes ? `${mnozne(dnes, "věc", "věci", "věcí")} na dnešek` : "dnes nic v kalendáři", poc].filter(Boolean).join(" · "))}</p></div>`;
  });

  if (u && u.problemy.length) h += bezpecne("Rutiny", () => `<div class="hlaska pozor">${ikona("pozor")}<span>${esc(mnozne(u.problemy.length, "rutina potřebuje", "rutiny potřebují", "rutin potřebuje"))} pozornost. <a href="#/vic" data-kotva="rutiny">Podrobnosti</a></span></div>`);

  h += bezpecne("Rozcestník", () => {
    const dl = (href, ik, nazev, cislo, popis, kotva = "") =>
      `<a href="${href}"${kotva ? ` data-kotva="${kotva}"` : ""}>${ikona(ik)}<span class="dl-hlava"><b class="dl-cislo"${cislo === "" ? ' aria-hidden="true"' : ""}>${cislo === "" ? "·" : cislo}</b>${esc(nazev)}</span><span>${esc(popis)}</span></a>`;
    const PROJ = {
      "knizni-nakupy": () => d.knihy ? [d.knihy.nalezeno, "tipů k nákupu"] : ["", "výkup a prodej knih"],
      "lego-hlidac": () => d.lego ? [d.lego.stats?.deals ?? 0, mnozne(d.lego.stats?.deals ?? 0, "příležitost", "příležitosti", "příležitostí").replace(/^\d+ /, "") + " na Bazoši"] : ["", "hlídač cen"],
      rodokmen: (p) => [p.pocet ?? "", "osob v rodokmenu"],
      "dum-puchlovice": (p) => [p.pocet ?? "", "domů v Puchlovicích"],
    };
    const rutinyPocet = u ? (u.claude.length + u.rutiny.length + (u.trezor ? 1 : 0)) : 0;
    // Pořadí (Vojta 13. 12.): Rodokmeny, Budovy, Knihy, LEGO nahoře, každý svou dlaždicí; Nákupy a Rutiny dole.
    const projekt = (p) => {
      const [c, popis] = (PROJ[p.slozka] || (() => ["", "projekt"]))(p);
      return dl(`/projekty/${esc(p.slozka)}/`, PROJEKT_IKONY[p.slozka] || "dokument", String(p.nazev).replace(/^\P{L}+/u, ""), c, popis);
    };
    const proj = d.projekty || [];
    const prvni = ["rodokmen", "dum-puchlovice", "knizni-nakupy", "lego-hlidac"];
    const nahore = prvni.map((s) => proj.find((p) => p.slozka === s)).filter(Boolean);
    // Náhledy z Továrny jsou jen ve Víc (Vojta 16. 12.)
    const ostatni = proj.filter((p) => !prvni.includes(p.slozka) && p.slozka !== "tovarna");
    return `<div class="dlazdice prehled-dlazdice">` + [
      ...nahore.map(projekt),
      d.majetek ? dl("#/vic", "info", "Majetek", cislo(d.majetek.polozek ?? 0), d.majetek.k_overeni ? `věcí v soupisu · ${d.majetek.k_overeni} k ověření` : "věcí v soupisu", "majetek") : "",
      st ? dl("#/vic", "soutez", "Soutěže", cislo(st.hrano), `hráno celkem · ${cislo(st.cekame)} čeká na los`, "souteze-stat") : "",
      dl("#/dnes", "dnes", "Dnes", dnes, dnes ? "věcí na dnešek" : "kalendář je volný"),
      dl("#/vic", "ukol", "Úkoly", zbyva.length, zbyva.length ? "čeká na Vojtu" : "všechno hotovo", "ukoly"),
      dl("#/domov", "domacnost", "Domácnost", prace.length, proslo ? `prací a oprav · ${proslo} po termínu` : "prací a oprav"),
      ...ostatni.map(projekt),
      dl("#/nakupy", "nakupy", "Nákupy", nakup, nakup ? "na nákupním seznamu" : "seznam je prázdný"),
      dl("#/vic", "rutiny", "Rutiny", u ? (u.problemy.length || rutinyPocet) : "–", !u ? "přehled se nenačetl" : u.problemy.length ? "potřebují pozornost" : "běží v pořádku", "rutiny"),
    ].join("") + `</div>`;
  });

  h += bezpecne("Čísla", () => {
    // Tři řádky po třech: Soutěže, Knihy, LEGO. Jednotky jsou v popisku, aby čísla měla stejnou šířku.
    const radky = [];
    if (st) radky.push(["Soutěže", "#/vic", "souteze-stat", [[cislo(st.vyhrano), "výher"], [winRate(st), "úspěšnost"], [cislo(st.ziskano_kc), "Kč získáno"]]]);
    const kp = d.knihy?.penize;
    if (kp) radky.push(["Knihy", "/projekty/knizni-nakupy/", "", [[cislo(kp.vydelano), kp.prodano ? `Kč vydělané · ${kp.prodano} prod.` : "Kč vydělané"], [cislo(kp.ocekavano), "Kč očekáváno"], [kp.v_obehu, "knih v oběhu"]]]);
    const ls = d.lego?.stats;
    if (ls) radky.push(["LEGO", "/projekty/lego-hlidac/", "", [[ls.deals ?? 0, "příležitostí"], [ls.profitable ?? 0, "se ziskem"], [cislo(ls.active ?? 0), "prohledáno"]]]);
    if (!radky.length) return "";
    return karta("cena", "Čísla", radky.map(([nazev, href, kotva, bunky]) =>
      `<a class="cisla-radek" href="${href}"${kotva ? ` data-kotva="${kotva}"` : ""}><span class="cisla-nazev">${esc(nazev)}</span><div class="cislice tri">${bunky.map(([c, t]) => `<div><b>${c}</b><span>${esc(t)}</span></div>`).join("")}</div></a>`).join(""));
  });

  h += bezpecne("Používanost", () => {
    const s = d.spotreba;
    if (!s?.skupiny?.length) return "";
    const pct = (v) => s.celkem ? Math.round((100 * v) / s.celkem) : 0;
    const top = s.skupiny.slice(0, 4);
    return karta("rutiny", "Kdo nejvíc čerpá limit", `<p class="slabe">Podíl na limitu Claude za ${mnozne(s.obdobi_dni, "den", "dny", "dní")} · ${esc(kdyCz(s.vytvoreno))}</p>` +
      top.map(([k, v], i) => `<div class="pruh"><span>${esc(k)}</span><span class="vpravo">${pct(v)}${NB}%</span><div class="stopa"><div style="width:${pct(v)}%;background:${BARVY[i]}"></div></div></div>`).join("") +
      `<div class="celky"><a class="tlacitko jemne" href="#/vic" data-kotva="spotreba">Celá spotřeba</a></div>`);
  });
  return h;
}

// ---------- Sekce: Dnes ----------
function sekceDnes(d) {
  const u = ulohy(d.ulohy);
  const zbyva = (d.ukoly_vojta || []).filter((x) => !x.hotovo);
  const osa = casovaOsa(d);
  const dnesPocet = osa.filter((p) => p.poradi <= 1).length;
  const poc = pocasiText(d.pocasi);
  let h = "";

  h += bezpecne("Souhrn", () => {
    const casti = [];
    if (zbyva.length) casti.push(`${mnozne(zbyva.length, "věc čeká", "věci čekají", "věcí čeká")} na tebe`);
    casti.push(dnesPocet ? `${mnozne(dnesPocet, "věc", "věci", "věcí")} na dnešek` : "dnes nic v kalendáři");
    if (poc) casti.push(poc);
    return `<div class="karta zvyraznena souhrn"><img src="/design-system/znak/znak.svg" alt=""><p>${esc(casti.join(" · "))}</p></div>`;
  });

  for (const x of d.upozorneni || []) h += bezpecne("Upozornění", () => karta("pozor", "Upozornění", md(x), "pozor"));

  if (u && u.problemy.length) {
    h += bezpecne("Rutiny", () => `<div class="hlaska pozor">${ikona("pozor")}<span>${esc(mnozne(u.problemy.length, "rutina potřebuje", "rutiny potřebují", "rutin potřebuje"))} pozornost: ${esc(u.problemy.map((x) => x.nazev).join(", "))}. <a href="#/vic" data-kotva="rutiny">Podrobnosti</a></span></div>`);
  }

  h += bezpecne("Čeká na tebe", () => {
    if (!zbyva.length) return "";
    const dalsi = zbyva.length > 3 ? `<a href="#/vic" data-kotva="ukoly">Všechny (${zbyva.length})</a>` : `<span class="stitek tlapky">${zbyva.length}</span>`;
    return karta("ukol", `Čeká na tebe ${dalsi}`, zbyva.slice(0, 3).map((x) => ukolRadek(x, true)).join(""));
  });

  h += bezpecne("Dnes a zítra", () => karta("kalendar", "Dnes a zítra",
    osa.length ? osa.map((p) => `<div class="radek${p.proslo ? " prosle" : ""}"><span>${osobaHtml(p.osoba)}${esc(p.text)}</span><span class="vpravo kdy">${esc(p.kdy || "dnes")}</span></div>`).join("")
      : prazdne("Dnes ani zítra nic. Užij si to.")));

  h += bezpecne("Soutěže", () => {
    if (!d.souteze) return "";
    const radky = d.souteze.split("\n");
    const i = radky.findIndex((r) => /^SOUHRN:/i.test(r));
    const souhrn = i >= 0 ? radky[i].replace(/^SOUHRN:\s*/i, "") : "";
    const zbytek = radky.filter((_, j) => j !== i).join("\n");
    const st = d.souteze_stat?.celkem;
    const cisla = st ? `<p class="slabe">Celkem od začátku</p><div class="cislice"><div><b>${cislo(st.hrano)}</b><span>hráno</span></div><div><b>${winRate(st)}</b><span>úspěšnost</span></div><div><b>${kc(st.ziskano_kc)}</b><span>získáno</span></div></div>
      <div class="celky"><a class="tlacitko jemne" href="#/vic" data-kotva="souteze-stat">Statistiky</a></div>` : "";
    return karta("soutez", "Soutěže", cisla + (souhrn ? `<p>${esc(souhrn)}</p>` : "") +
      `<details data-klic="souteze"><summary>Celý přehled · ${esc(kdyCz(d.souteze_cas))}</summary>${md(zbytek)}</details>`);
  });
  return h;
}

// ---------- Sekce: Nákupy ----------
function sekceNakupy(d) {
  const seznamy = Object.fromEntries((d.pripominky || []).map((s) => [s.nazev, s.polozky]));
  let h = bezpecne("Nákupní seznam", () => {
    const vse = seznamy["Nákupy"] || [];
    if (!vse.length) return karta("nakupy", "Nákupní seznam", prazdne("Prázdný."));
    const sTerminem = vse.filter((p) => p.termin || p.proslo).sort((a, b) => (parsuj(a.termin) || 0) - (parsuj(b.termin) || 0));
    const bez = vse.filter((p) => !p.termin && !p.proslo);
    return karta("nakupy", `Nákupní seznam <span class="stitek">${vse.length}</span>`,
      sTerminem.map((p) => `<div class="radek${p.proslo ? " prosle" : ""}"><span>${esc(p.text)}</span><span class="vpravo">${esc(denCz(parsuj(p.termin)))}</span></div>`).join("") +
      (bez.length ? `<details data-klic="nakupy-bez"><summary>Bez termínu (${bez.length})</summary>${bez.map((p) => `<div class="radek"><span>${esc(p.text)}</span></div>`).join("")}</details>` : ""));
  });

  if (d.lego) h += bezpecne("LEGO", () => {
    const s = d.lego.stats || {};
    const seZiskem = (d.lego.top || []).filter((i) => (i.zisk ?? 0) > 0);
    return karta("cena", "LEGO na Bazoši",
      `<div class="cislice"><div><b>${s.deals ?? 0}</b><span>příležitostí</span></div><div><b>${s.profitable ?? seZiskem.length}</b><span>se ziskem</span></div><div><b>${s.active != null ? cislo(s.active) : "–"}</b><span>prohledáno</span></div></div>` +
      (seZiskem.length ? `<h3>Se ziskem</h3>` + seZiskem.map((i) => `<a class="radek" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(i.nazev)}</span><span class="vpravo">+${kc(i.zisk)} · ${i.marze}${NB}%</span></a>`).join("") : prazdne("Teď nic se ziskem."))
      + `<p class="slabe">Data z ${esc(String(kdyCz(d.lego.aktualizace)).replace(/\.$/, ""))}. Příležitost je inzerát s velkým ziskem i marží, jak ji počítá hlídač.</p><div class="celky"><a class="tlacitko jemne" href="/projekty/lego-hlidac/">Celý přehled</a></div>`);
  });

  if (d.tv) h += bezpecne("TV Sony", () => karta("hlidace", "TV Sony",
    `<p class="slabe">Poslední měření ${esc(kdyCz(d.tv.datum))}</p><div class="md"><ul>${d.tv.polozky.map((p) => `<li>${esc(p.replace(/(?<![\d"])(\d{1,3}(?: \d{3})+)(?![\d"])/, (x) => x.replace(/ /g, NB) + NB + "Kč"))}</li>`).join("")}</ul></div>`));

  if (d.knihy) h += bezpecne("Knižní nákupy", () => {
    const k = d.knihy;
    return karta("dokument", `Knižní nákupy <span class="stitek">${k.nalezeno}</span>`,
      (k.top.length ? k.top.map((b) => {
        const pozn = [b.auction ? "aukce do " + denCz(parsuj(b.auctionEnd)) : "", b.tier === "ověřit" ? "ověřit" : "jisté"].filter(Boolean).join(" · ");
        const url = /^https:\/\//.test(b.listingUrl || "") ? b.listingUrl : "#/nakupy";
        return `<a class="radek" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span>${esc(b.title)}<br><span class="slabe">${kc(b.askPrice)} · ${esc(pozn)}</span></span><span class="vpravo">+${kc(b.profit)}</span></a>`;
      }).join("") : prazdne("Žádné nové tipy.")) +
      `<div class="celky"><a class="tlacitko jemne" href="/projekty/knizni-nakupy/">Všechny knihy a stavy</a></div>`);
  });

  h += `<p class="slabe" style="margin:var(--m-4) var(--m-1)">Brzy přibude: páteční košík na Rohlík, pravidelné nákupy a soundbary.</p>`;
  return h;
}

// ---------- Sekce: Domácnost ----------
function seznamSTerminy(polozky) {
  if (!polozky.length) return prazdne("Nic.");
  const serazene = [...polozky].sort((a, b) => (b.proslo - a.proslo) || ((parsuj(a.termin) || 9e15) - (parsuj(b.termin) || 9e15)));
  return serazene.map((p) => `<div class="radek${p.proslo ? " prosle" : ""}"><span>${esc(p.text)}</span><span class="vpravo">${esc(denCz(parsuj(p.termin)))}</span></div>`).join("");
}
function sekceDomov(d) {
  const seznamy = Object.fromEntries((d.pripominky || []).map((s) => [s.nazev, s.polozky]));
  let h = bezpecne("Domácí práce", () => karta("ukol", "Domácí práce", seznamSTerminy(seznamy["Domácí práce"] || [])));
  h += bezpecne("Opravit", () => karta("upravit", "Opravit", seznamSTerminy(seznamy["Opravit"] || [])));
  h += bezpecne("Další seznamy", () => {
    const dalsi = (d.pripominky || []).filter((s) => !["Domácí práce", "Opravit", "Nákupy"].includes(s.nazev));
    return dalsi.length ? karta("projekty", "Další seznamy", dalsi.map((s) => `<details data-klic="seznam-${esc(s.nazev)}"><summary>${esc(s.nazev)}&nbsp;<span class="stitek">${s.polozky.length}</span></summary>${seznamSTerminy(s.polozky)}</details>`).join("")) : "";
  });
  h += `<p class="slabe" style="margin:var(--m-4) var(--m-1)">Brzy přibude: ovládání fontánky, vysavače, hlavic a HomePodu.</p>`;
  return h;
}

// ---------- Sekce: Víc ----------
const PROJEKT_IKONY = { tovarna: "hra", rodokmen: "projekty", "dum-puchlovice": "domacnost", "lego-hlidac": "cena", "knizni-nakupy": "dokument", domacnost: "domacnost" };
const MODELY = (m) => /opus/i.test(m) ? "Opus" : /sonnet/i.test(m) ? "Sonnet" : /haiku/i.test(m) ? "Haiku" : /fable/i.test(m) ? "Fable" : m;

function sekceVic(d) {
  const u = ulohy(d.ulohy);
  let h = bezpecne("Pro Vojtu", () => {
    const vse = d.ukoly_vojta || [];
    if (!vse.length) return "";
    const zbyva = vse.filter((x) => !x.hotovo), hotove = vse.filter((x) => x.hotovo);
    const skupiny = [...new Set(zbyva.map((x) => x.skupina))];
    const obsah = zbyva.length ? skupiny.map((sk) => `<h3>${esc(sk)}</h3>` + zbyva.filter((x) => x.skupina === sk).map((x) => ukolRadek(x)).join("")).join("") : prazdne("Všechno hotovo.");
    return karta("ukol", `Pro Vojtu <span class="stitek tlapky">${zbyva.length}</span>`, obsah +
      (hotove.length ? `<details data-klic="hotovo"><summary>Hotovo: ${hotove.length}</summary>${hotove.map((x) => ukolRadek(x)).join("")}</details>` : ""), "", "ukoly");
  });

  h += bezpecne("Projekty", () => `<p class="oddil" id="projekty">Projekty</p><div class="dlazdice">${(d.souteze_stat ? `<a href="#/vic" data-kotva="souteze-stat">${ikona("soutez")}Soutěže</a>` : "") + (d.majetek ? `<a href="#/vic" data-kotva="majetek">${ikona("info")}Majetek</a>` : "") + (d.projekty || []).map((p) =>
    `<a href="/projekty/${esc(p.slozka)}/">${ikona(PROJEKT_IKONY[p.slozka] || "dokument")}${esc(String(p.nazev).replace(/^\P{L}+/u, ""))}</a>`).join("")}</div>`);
  h += bezpecne("Soutěže", () => soutezeKarta(d.souteze_stat));
  h += bezpecne("Majetek", () => majetekKarta(d.majetek));

  h += `<p class="oddil" id="rutiny">Rutiny</p>`;
  h += bezpecne("Stav rutin", () => {
    if (!u) return karta("rutiny", "Stav", prazdne("Přehled se nenačetl."));
    const souhrn = u.problemy.length
      ? `<div class="hlaska pozor">${ikona("pozor")}<span>Pozornost potřebuje: <b>${esc(u.problemy.map((x) => x.nazev).join(", "))}</b></span></div>`
      : `<div class="hlaska ok">${ikona("hotovo")}<span>Všechno běží, jak má.</span></div>`;
    return karta("rutiny", "Stav", souhrn + `<p class="slabe">Kontrola ${esc(kdyCz(u.ted))}. Přehled úloh Minie z ${esc(kdyCz(u.cas))}${u.stary ? ", je starý (přehled úloh neběží?)" : ""}.</p>`, u.problemy.length ? "pozor" : "");
  });
  h += `<details class="sprava" data-klic="sprava"><summary>Úlohy, rutiny a spotřeba Minie</summary>`;
  if (u) {
    h += bezpecne("Úlohy Minie", () => karta("kalendar", "Úlohy Minie", u.claude.length ? u.claude.map(ulohaRadek).join("") : prazdne("Přehled zatím není.")));
    h += bezpecne("Rutiny na Macu", () => karta("nastaveni", "Rutiny na Macu", u.rutiny.map(ulohaRadek).join("") + (u.trezor ? ulohaRadek(u.trezor) : "") +
      (u.odhad ? `<p class="slabe">Stav je odhadnutý z jejich záznamů.</p>` : "")));
  }
  h += bezpecne("Spotřeba", () => spotrebaKarta(d.spotreba));
  h += bezpecne("Minie", () => karta("kocka", "Minie", `<p class="slabe">Data z domácích aplikací ${esc(kdyCz(d.export_cas))}.</p>`));
  h += `</details>`;
  return h;
}

// Spotřeba limitu Claude: podíl skupin, dny, nejnáročnější relace.
const BARVY = ["var(--graf-1)", "var(--graf-2)", "var(--graf-3)", "var(--graf-4)", "var(--graf-5)", "var(--graf-6)", "var(--linka)"];
// ---------- Soutěže: statistiky z trackeru (stav/souteze-statistiky.json, zapisuje relace Soutěže) ----------
const winRate = (c) => (c.vyhrano + c.prohrano) ? `${String(c.win_rate ?? (100 * c.vyhrano / (c.vyhrano + c.prohrano)).toFixed(1)).replace(".", ",")}${NB}%` : "–";
const datumKratce = (s) => { const t = new Date(s); return isNaN(t) ? esc(s) : `${t.getDate()}.${NB}${t.getMonth() + 1}.`; };
function soutezeKarta(s) {
  if (!s?.celkem) return "";
  const c = s.celkem, o = s.osoby || {};
  let h = `<p class="slabe">Celkem od začátku · z trackeru ${esc(kdyCz(s.cas))}</p>`;
  h += `<div class="cislice">
    <div><b>${cislo(c.hrano)}</b><span>hráno</span></div>
    <div><b>${cislo(c.cekame)}</b><span>čeká na los</span></div>
    <div><b>${winRate(c)}</b><span>úspěšnost (${c.vyhrano}/${c.vyhrano + c.prohrano})</span></div>
    <div><b>${cislo(c.ziskano_kc)}</b><span>Kč získáno</span></div>
    <div><b>${cislo(c.ve_hre_kc / 1000)}</b><span>tis. Kč ve hře</span></div>
    <div><b>${cislo(c.ocekavana_kc)}</b><span>Kč čekaná hodnota</span></div></div>`;
  const lide = [["vojta", "V", "Vojta"], ["anicka", "A", "Anička"]].filter(([k]) => o[k]);
  if (lide.length) {
    const max = Math.max(...lide.map(([k]) => o[k].hrano || 0), 1);
    h += `<h3>Kdo hraje</h3>` + lide.map(([k, zn, jm]) => {
      const x = o[k];
      return `<div class="pruh"><span><span class="osoba">${zn}</span> ${jm}</span><span class="vpravo">${cislo(x.hrano || 0)} · výher ${x.vyhrano || 0} · ${kc(x.ziskano_kc || 0)}</span>
        <div class="stopa"><div style="width:${Math.round(100 * (x.hrano || 0) / max)}%"></div></div></div>`;
    }).join("");
  }
  if (c.minuty) h += `<p class="slabe">Strávený čas asi ${mnozne(Math.round(c.minuty / 60), "hodina", "hodiny", "hodin")}, tedy ${kc(c.kc_za_hodinu ?? (c.ziskano_kc / (c.minuty / 60)))} za hodinu. Propadlo ${c.propadlo}.</p>`;
  if (s.vyhry?.length) h += `<h3>Výhry</h3>` + s.vyhry.map((v) => `<div class="radek"><span>${v.kdo ? `<span class="osoba">${esc(v.kdo)}</span> ` : ""}${esc(v.nazev)}<br><span class="slabe">${datumKratce(v.datum)} · ${esc(v.stav || "")}</span></span><span class="vpravo">${kc(v.hodnota_kc)}</span></div>`).join("");
  if (s.brzy_vysledky?.length) {
    const radek = (v) => `<div class="radek"><span>${esc(v.nazev)}</span><span class="vpravo kdy">${datumKratce(v.kdy)}</span></div>`;
    const dalsi = s.brzy_vysledky.slice(3);
    h += `<h3>Brzy výsledky</h3>` + s.brzy_vysledky.slice(0, 3).map(radek).join("") +
      (dalsi.length ? `<details data-klic="brzy-vysledky"><summary>Další (${dalsi.length})</summary>${dalsi.map(radek).join("")}</details>` : "");
  }
  if (s.po_tydnech?.length) {
    const max = Math.max(...s.po_tydnech.map((t) => t.hrano || 0), 1);
    h += `<h3>Po týdnech</h3><div class="sloupce">${s.po_tydnech.map((t) => `<div class="sloupec"><small>${t.hrano || 0}</small><div class="sloupec-telo" style="height:${Math.round(100 * (t.hrano || 0) / max)}%"><div style="flex:1;background:var(--hlavni)"></div></div><span>${datumKratce(t.tyden)}</span></div>`).join("")}</div>`;
  }
  return karta("soutez", "Soutěže", h, "", "souteze-stat");
}

// ---------- Majetek: soupis domácnosti (projekty/majetek/data, zapisuje relace Majetek; appka jen čte) ----------
function majetekKarta(m) {
  if (!m) return "";
  const kat = (m.kategorie || []).filter((k) => k.polozek);
  let h = `<p class="slabe">Soupis z fotek · ${esc(kdyCz(m.aktualizovano))}</p>
    <div class="cislice tri"><div><b>${cislo(m.polozek ?? 0)}</b><span>věcí</span></div><div><b>${cislo(m.k_overeni ?? 0)}</b><span>k ověření</span></div><div><b>${cislo(m.k_prodeji_kc ?? 0)}</b><span>Kč k prodeji</span></div></div>`;
  if (m.navrhy_prodeje?.length) h += `<h3>Návrhy k prodeji</h3>` + m.navrhy_prodeje.map((n) =>
    `<div class="radek"><span>${esc(n.nazev)}<br><span class="slabe">${esc([n.kde, n.stav, n.proc].filter(Boolean).join(" · "))}</span></span><span class="vpravo">${kc(n.odhad_kc)}</span></div>`).join("");
  if (!kat.length) return karta("info", "Majetek", h + prazdne("Soupis je zatím prázdný. Pošli Minie fotku police nebo krabice."), "", "majetek");
  h += `<h3>Podle druhu</h3>` + kat.map((k) => `<details data-klic="majetek-${esc(k.kategorie)}"><summary>${esc(k.nazev)} · ${k.polozek}${k.kusu && k.kusu !== k.polozek ? ` (${k.kusu}${NB}ks)` : ""}</summary>` +
    (k.polozky || []).map((x) => `<div class="radek"><span>${esc(x.nazev)}${x.poznamka ? ` <span class="slabe">· ${esc(x.poznamka)}</span>` : ""}<br><span class="slabe">${esc(x.misto || "místo neznámé")}</span></span><span class="vpravo">${x.overit ? `<span class="stitek">ověřit</span>` : ""}${(x.pocet || 1) > 1 ? ` ${x.pocet}${NB}×` : ""}</span></div>`).join("") + `</details>`).join("");
  return karta("info", "Majetek", h, "", "majetek");
}

function spotrebaKarta(s) {
  if (!s) return karta("rutiny", "Spotřeba Minie", prazdne("Zatím nespočítáno."));
  const skupiny = s.skupiny.map(([k]) => k);
  const barva = (k) => BARVY[Math.min(skupiny.indexOf(k), BARVY.length - 1)];
  const pct = (v) => s.celkem ? Math.round((100 * v) / s.celkem) : 0;
  let h = `<p class="slabe">Podíl na využití limitu za ${mnozne(s.obdobi_dni, "den", "dny", "dní")} · ${esc(kdyCz(s.vytvoreno))}</p>`;
  h += s.skupiny.map(([k, v]) => `<div class="pruh"><span>${esc(k)}</span><span class="vpravo">${pct(v)}${NB}%</span>
    <div class="stopa"><div style="width:${pct(v)}%;background:${barva(k)}"></div></div></div>`).join("");
  const soucty = s.dny.map((d) => Object.entries(d).filter(([k]) => k !== "den").reduce((a, [, v]) => a + v, 0));
  const max = Math.max(...soucty, 0.01);
  h += `<h3>Po dnech</h3><div class="sloupce">${s.dny.map((d, i) => {
    const casti = Object.entries(d).filter(([k]) => k !== "den");
    return `<div class="sloupec"><small>${pct(soucty[i])}${NB}%</small><div class="sloupec-telo" style="height:${(100 * soucty[i]) / max}%">${casti.map(([k, v]) => `<div style="flex:${v};background:${barva(k)}"></div>`).join("")}</div><span>${esc(denCz(parsuj(d.den)))}</span></div>`;
  }).join("")}</div>`;
  h += `<h3>Nejnáročnější relace</h3>` + s.relace.slice(0, 6).map((r) => `<div class="radek"><span>${esc(r.nazev)}</span>
    <span class="vpravo">${pct(r.vaha)}${NB}% · ${esc([...new Set(Object.keys(r.modely).filter((m) => !m.startsWith("<")).map(MODELY))].join(", "))}</span></div>`).join("");
  return karta("rutiny", "Spotřeba Minie", h, "", "spotreba");
}

// ---------- Vykreslení, navigace, načítání ----------
const SEKCE = { prehled: sekcePrehled, dnes: sekceDnes, nakupy: sekceNakupy, domov: sekceDomov, vic: sekceVic };
let data = null, klicDat = "";

function vykresli(d) {
  const otevrene = new Set([...document.querySelectorAll("details[open][data-klic]")].map((x) => x.dataset.klic));
  for (const [id, fn] of Object.entries(SEKCE)) $(`#s-${id}`).innerHTML = bezpecne(id, () => fn(d));
  document.querySelectorAll("details[data-klic]").forEach((x) => { if (otevrene.has(x.dataset.klic)) x.open = true; });
}

const pozice = {};
let aktualni = null;
function sekceZHashe() {
  const h = location.hash.replace(/^#\/?/, "");
  return SEKCE[h] ? h : ({ hlidace: "nakupy", domacnost: "domov", projekty: "vic", rutiny: "vic" }[h] || "prehled");
}
// Projekty se otevírají uvnitř appky (#/p/projekty/…), ne v novém okně: appka má jen jedno okno.
let odkudProjekt = "#/vic";
function projektZHashe() {
  const m = location.hash.match(/^#\/p(\/projekty\/[^#]*)$/);
  return m ? m[1] : null;
}
function ukazProjekt(cesta) {
  if (aktualni && aktualni !== "projekt") pozice[aktualni] = scrollY;
  aktualni = "projekt";
  const r = $("#ramec");
  if (r.dataset.cesta !== cesta) { r.dataset.cesta = cesta; r.src = cesta; }
  document.querySelectorAll(".stranka").forEach((s) => (s.hidden = s.id !== "s-projekt"));
  document.querySelectorAll(".lista a").forEach((a) => a.dataset.sekce === "vic" ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const slozka = cesta.split("/")[2];
  const p = (data?.projekty || []).find((x) => x.slozka === slozka);
  const nazev = p ? String(p.nazev).replace(/^\P{L}+/u, "") : "Projekt";
  $("#nadpis").textContent = nazev;
  $("#podnadpis").textContent = "";
  document.title = `${nazev} · Domov`;
  document.body.classList.add("v-projektu");
  $("#zpet").hidden = false;
  scrollTo(0, 0);
}
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a[href]");
  if (!a) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/projekty/")) return;
  e.preventDefault();
  if (!projektZHashe()) odkudProjekt = location.hash || "#/vic";
  location.hash = `#/p${url.pathname}${url.search}`;
});
$("#zpet").addEventListener("click", () => { location.hash = odkudProjekt; });

function ukaz() {
  const projekt = projektZHashe();
  if (projekt) return ukazProjekt(projekt);
  document.body.classList.remove("v-projektu");
  $("#zpet").hidden = true;
  const id = sekceZHashe();
  if (aktualni && aktualni !== id) pozice[aktualni] = scrollY;
  const zmena = aktualni !== id;
  aktualni = id;
  document.querySelectorAll(".stranka").forEach((s) => (s.hidden = s.dataset.sekce !== id));
  document.querySelectorAll(".lista a").forEach((a) => a.dataset.sekce === id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const nazev = document.querySelector(`.stranka[data-sekce="${id}"]`).dataset.nazev;
  $("#nadpis").textContent = nazev;
  document.title = id === "prehled" ? "Domov" : `${nazev} · Domov`;
  podnadpis();
  if (location.hash !== `#/${id}`) history.replaceState(null, "", `#/${id}`);
  if (zmena) {
    const kotva = ukaz.kotva && document.getElementById(ukaz.kotva);
    ukaz.kotva = null;
    if (kotva) { const det = kotva.closest("details"); if (det) det.open = true; kotva.scrollIntoView(); } else scrollTo(0, pozice[id] || 0);
    $("#nadpis").focus({ preventScroll: true });
  }
}
// Klepnutí na aktivní záložku vyjede nahoru; odkazy s data-kotva sjedou na kartu v cílové sekci.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='#/']");
  if (!a) return;
  if (a.dataset.kotva) ukaz.kotva = a.dataset.kotva;
  if (a.closest(".lista") && a.dataset.sekce === aktualni) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); }
});

function podnadpis() {
  const casti = [];
  if (aktualni === "prehled" || aktualni === "dnes" || !aktualni) casti.push(new Date().toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" }));
  if (nacti.cas) casti.push(`aktualizováno ${cas(nacti.cas)}`);
  $("#podnadpis").textContent = casti.join(" · ");
}

async function nacti(vynutit = false) {
  if (nacti.bezi) return;
  nacti.bezi = true;
  $("#obnovit").classList.add("nacita");
  try {
    const r = await fetch("/api/prehled", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const klic = JSON.stringify(d, (k, v) => (k === "ted" || (v && v.id === "cz.minie.domov")) ? undefined : v);
    if (vynutit || klic !== klicDat) { data = d; klicDat = klic; vykresli(d); }
    nacti.cas = new Date();
    $("#offline").hidden = true;
    try { localStorage.setItem("domov-data", JSON.stringify({ cas: nacti.cas.toISOString(), d })); } catch {}
  } catch (e) {
    let ulozene = null;
    try { ulozene = JSON.parse(localStorage.getItem("domov-data")); } catch {}
    if (ulozene && !data) { data = ulozene.d; vykresli(data); }
    if (data) {
      const o = $("#offline");
      o.innerHTML = `${ikona("offline")}<span>Offline · data z ${esc(kdyCz(new Date(ulozene?.cas || nacti.cas)))}. Jsi doma, nebo v Tailscale?</span>`;
      o.hidden = false;
    } else {
      $(`#s-${aktualni && aktualni !== "projekt" ? aktualni : "prehled"}`).innerHTML = `<div class="karta"><div class="prazdne">${ikona("offline")}<b>Minie neodpovídá</b>Appka se nespojila s Macem. Jsi doma, nebo v Tailscale?<br>
        <button class="tlacitko" data-znovu>${ikona("obnovit")}Zkusit znovu</button></div></div>`;
    }
  }
  $("#obnovit").classList.remove("nacita");
  nacti.bezi = false;
  podnadpis();
  ukaz();
}

window.addEventListener("hashchange", ukaz);
$("#obnovit").addEventListener("click", async () => { await nacti(true); if ($("#offline").hidden) toast(`Aktualizováno ${cas(new Date())}.`); });
document.addEventListener("click", (e) => { if (e.target.closest("[data-znovu]")) nacti(true); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) nacti(); });
setInterval(podnadpis, 60000);
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("/sw.js").catch(() => {});
// Appka se vždy otevírá na Přehledu: při spuštění i po návratu, když byla aspoň 10 minut na pozadí.
const NA_PREHLED_PO = 10 * 60 * 1000;
let skrytaOd = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { skrytaOd = Date.now(); return; }
  if (skrytaOd && Date.now() - skrytaOd >= NA_PREHLED_PO && location.hash !== "#/prehled") { scrollTo(0, 0); location.hash = "#/prehled"; }
});
if (location.hash !== "#/prehled") history.replaceState(null, "", "#/prehled");
ukaz();
nacti();
