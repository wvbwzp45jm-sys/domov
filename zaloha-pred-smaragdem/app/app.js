"use strict";
// Domov: rodinná appka Minie. Bez knihoven, data z /api/prehled, jediný zápis je odškrtnutí úkolu (/api/ukol).

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kc = (n) => n == null ? "" : Math.round(n).toLocaleString("cs-CZ") + " Kč";
const karta = (nadpis, obsah, trida = "") => `<div class="karta ${trida}"><h2>${nadpis}</h2>${obsah}</div>`;
const prazdne = (t) => `<p class="slabe">${esc(t)}</p>`;

function datumCz(s) {
  const m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s || "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
}

// Malý převod markdownu: nadpisy, odrážky, tučné. Nejdřív escapuje, takže HTML z dat neprojde.
function md(text) {
  const out = [];
  let seznam = false;
  for (const r of String(text || "").split("\n")) {
    let t = esc(r).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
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

function pocasi(t) {
  if (!t) return prazdne("Předpověď zatím není.");
  if (t.startsWith("CHYBA")) return prazdne(t);
  const stavy = { Drizzle: "mrholení", Rain: "déšť", "Heavy Rain": "silný déšť", Snow: "sníh", Flurries: "poletování sněhu", Sleet: "déšť se sněhem",
    Cloudy: "zataženo", "Mostly Cloudy": "převážně oblačno", "Partly Cloudy": "polojasno", Clear: "jasno", Sunny: "slunečno", "Mostly Sunny": "převážně slunečno",
    Fog: "mlha", Windy: "větrno", Thunderstorms: "bouřky" };
  let cisty = t.replace(/end tell.*/s, "").replace(/(\d+,\d)\d+/g, "$1").replace(/\s*,\s*$/, "").replace(/\s*,(?!\d)\s*/g, ", ");
  cisty = cisty.replace(/[A-Z][A-Za-z ]+[a-z]/g, (w) => stavy[w.trim()] || w)
    .replace(/srážky (\d+(?:,\d+)?)/, (_, p) => `srážky ${Math.round(parseFloat(p.replace(",", ".")) * 100)} %`); // ze zkratky je to podíl 0–1
  return `<p>${esc(cisty)}</p>`;
}

function seznamUkolu(polozky) {
  if (!polozky.length) return prazdne("Nic.");
  return polozky.map((p) => `<div class="radek"><span class="${p.proslo ? "proslo" : ""}">${esc(p.text)}</span>
    <span class="vpravo ${p.proslo ? "proslo" : ""}">${p.termin ? esc(p.termin) : ""}${p.proslo ? " ⚠️" : ""}</span></div>`).join("");
}

// Úkoly, které musí udělat Vojta sám (data/ukoly-vojta.md, udržuje Minie).
// Checkbox odškrtne úkol přímo v souboru (POST /api/ukol), Minie hotové po týdnu smaže.
function ukolRadek(x) {
  return `<label class="radek ukol${x.hotovo ? " hotovo" : ""}"><span><input type="checkbox" data-ukol="${esc(x.text)}"${x.hotovo ? " checked" : ""}> ${esc(x.text)}</span><span class="vpravo">${esc(x.od)}</span></label>`;
}

function ukolyVojta(u) {
  const zbyva = u.filter((x) => !x.hotovo);
  const hotove = u.filter((x) => x.hotovo);
  if (!u.length) return "";
  const skupiny = [...new Set(zbyva.map((x) => x.skupina))];
  const obsah = zbyva.length ? skupiny.map((sk) => `<h3>${esc(sk)}</h3>` + zbyva.filter((x) => x.skupina === sk).map(ukolRadek).join("")).join("") : prazdne("Všechno hotovo. 🎉");
  const hotovo = hotove.length ? `<details class="slabe"><summary>Hotovo: ${hotove.length}</summary>${hotove.map(ukolRadek).join("")}</details>` : "";
  return karta(`📌 Pro Vojtu <span class="stitek">${zbyva.length}</span>`, obsah + hotovo);
}

document.addEventListener("change", async (e) => {
  const el = e.target;
  if (!el.matches || !el.matches("input[data-ukol]")) return;
  el.disabled = true;
  try {
    const r = await fetch("/api/ukol", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: el.dataset.ukol, hotovo: el.checked }) });
    if (!r.ok) throw new Error(r.status);
  } catch (err) {
    el.checked = !el.checked;
    alert("Nepodařilo se uložit, zkus to znovu.");
  }
  nacti();
});


// Úlohy a rutiny: kdy běží a jestli jsou v pořádku (data z /api/prehled → ulohy).
const STAV = { ok: ["🟢", "v pořádku"], pozor: ["🟠", "pozor"], chyba: ["🔴", "chyba"], vypnuto: ["⚪", "vypnuto"], ceka: ["⚪", "čeká na 1. běh"] };
function kdyCz(iso) {
  if (!iso) return "–";
  const t = new Date(iso), dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const den = new Date(t); den.setHours(0, 0, 0, 0);
  const rozdil = Math.round((den - dnes) / 864e5);
  const cas = t.toLocaleTimeString("cs-CZ", { hour: "numeric", minute: "2-digit" });
  return ({ "-1": "včera", 0: "dnes", 1: "zítra" }[rozdil] ?? `${t.getDate()}. ${t.getMonth() + 1}.`) + " " + cas;
}
function ulohaRadek(x) {
  const [ikona, slovo] = STAV[x.stav] || ["⚪", x.stav];
  const casy = [`naposledy ${kdyCz(x.posledni)}`, x.dalsi ? `příště ${kdyCz(x.dalsi)}` : ""].filter(Boolean).join(" · ");
  return `<div class="uloha stav-${esc(x.stav)}"><div class="radek"><span>${ikona} <b>${esc(x.nazev)}</b></span><span class="vpravo">${esc(x.kdy)}</span></div>
    <p class="slabe">${esc(slovo)} · ${esc(casy)}${x.pozn ? `<br>${esc(x.pozn)}` : ""}</p></div>`;
}
function ulohyKarty(u) {
  if (!u) return karta("⚙️ Úlohy a rutiny", prazdne("Přehled se nenačetl."));
  const c = u.claude, l = u.launchd;
  const souhrn = u.problemy ? `<p class="proslo"><b>⚠️ Pozornost potřebuje: ${u.problemy}</b></p>` : `<p class="ok"><b>✓ Všechno běží, jak má.</b></p>`;
  let h = karta("🩺 Stav", souhrn + `<p class="slabe">Kontrola ${kdyCz(u.ted)}. Úlohy Claude ze snímku ${kdyCz(c.cas)}${c.stary ? " ⚠️ snímek je starý (úloha Přehled úloh neběží?)" : ""}.</p>`, u.problemy ? "varovani" : "");
  h += karta("🤖 Plánované úlohy Claude", c.ulohy.length ? c.ulohy.map(ulohaRadek).join("") : prazdne("Snímek zatím není."));
  h += karta("⏱️ Rutiny na Macu (launchd)", l.rutiny.map(ulohaRadek).join("") + ulohaRadek(u.trezor) +
    (l.launchctl ? "" : `<p class="slabe">Stav rutin je odhadnutý z jejich logů.</p>`));
  return h;
}
function ulohyVarovani(u) {
  if (!u || !u.problemy) return "";
  const vse = [...u.claude.ulohy, ...u.launchd.rutiny, u.trezor].filter((x) => x.stav === "chyba" || x.stav === "pozor");
  return karta("🩺 Úlohy a rutiny", vse.map(ulohaRadek).join("") + (u.claude.stary ? prazdne("Snímek úloh Claude je starý.") : "") + `<p><a href="#rutiny">Celý přehled</a></p>`, "varovani");
}

function stranky(d) {
  const seznamy = Object.fromEntries((d.pripominky || []).map((s) => [s.nazev, s.polozky]));
  const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const tyden = new Date(dnes); tyden.setDate(tyden.getDate() + 7);
  const brzy = (seznamy["Domácí práce"] || []).filter((p) => p.proslo || (datumCz(p.termin) && datumCz(p.termin) <= tyden));

  // Dnes
  let h = "";
  for (const u of d.upozorneni || []) h += karta("⚠️ Upozornění", md(u), "varovani");
  h += ulohyVarovani(d.ulohy);
  h += ukolyVojta(d.ukoly_vojta || []);
  h += karta("🌤️ Počasí", pocasi(d.pocasi));
  h += karta("📅 Kalendář", d.kalendar?.length ? d.kalendar.map((k) => { const m = /^(.*?)\s*\[([^\]]+)\]$/.exec(k); const t = (m ? m[1] : k).replace(/\b(A\+V|V|A): /, (_, x) => ({ "A+V": "oba", V: "Vojta", A: "Anna" }[x]) + " · "); return `<div class="radek"><span>${esc(t)}</span>${m ? `<span class="vpravo">${esc(m[2])}</span>` : ""}</div>`; }).join("") : prazdne("Dnes nic."));
  h += karta("🧹 Úkoly na tento týden", seznamUkolu(brzy));
  h += karta("🎁 Soutěže", d.souteze ? md(d.souteze) + `<p class="slabe">Stav z ${esc(d.souteze_cas || "?")}</p>` : prazdne("Dnešní lov ještě neproběhl."));
  $("#dnes").innerHTML = h;

  // Nákupy
  h = karta("📝 Nákupní seznam (Připomínky)", seznamUkolu(seznamy["Nákupy"] || []));
  h += karta("🥕 Rohlík", prazdne("Páteční košík připraví Minie, objednávku odešlete vy v appce. Zapne se po připojení Rohlíku (krok 7)."));
  h += karta("🔁 Pravidelné nákupy", prazdne("Kdy co dojde a co je v akci. Přibude, až Minie převezme hlídání nákupů (krok 8)."));
  $("#nakupy").innerHTML = h;

  // Hlídače
  h = "";
  if (d.lego) {
    const s = d.lego.stats || {};
    h += karta("🧱 LEGO na Bazoši",
      `<div class="cisla"><div class="cislo"><b>${s.active ?? "–"}</b><span>inzerátů</span></div>
       <div class="cislo"><b>${s.profitable ?? "–"}</b><span>ziskových</span></div>
       <div class="cislo"><b>${s.deals ?? "–"}</b><span>top</span></div></div>` +
      d.lego.top.map((i) => `<div class="radek"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${esc(i.nazev)}</a>
        <span class="vpravo">+${kc(i.zisk)} · ${i.marze} %</span></div>`).join("") +
      `<p class="slabe">Data z ${esc(d.lego.aktualizace || "?")}. Skener se na hubu staví znovu. <a href="/projekty/lego-hlidac/">Celý přehled</a></p>`);
  }
  if (d.tv) {
    h += karta("📺 TV Sony", `<p class="slabe">Poslední měření ${esc(d.tv.datum)}</p><ul>${d.tv.polozky.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`);
  }
  h += karta("🔊 Soundbary", d.soundbary ? prazdne("Log je v data/ceny/soundbary.md.") : prazdne("Začne po převzetí pondělní úlohy."));
  h += karta("📚 Knižní nákupy", prazdne("Čeká na export 159 knih z Vojtova účtu a nový skener."));
  $("#hlidace").innerHTML = h;

  // Domácnost
  h = karta("🏠 Ovládání", prazdne("Fontánka, vysavač, hlavice a HomePod přibudou s Home Assistantem (krok 10)."));
  h += karta("🧹 Domácí práce", seznamUkolu(seznamy["Domácí práce"] || []));
  h += karta("🔧 Opravit", seznamUkolu(seznamy["Opravit"] || []));
  const dalsi = (d.pripominky || []).filter((s) => !["Domácí práce", "Opravit", "Nákupy"].includes(s.nazev));
  if (dalsi.length) h += karta("📋 Další seznamy", dalsi.map((s) => `<details><summary>${esc(s.nazev)} <span class="stitek">${s.polozky.length}</span></summary>${seznamUkolu(s.polozky)}</details>`).join(""));
  $("#domacnost").innerHTML = h;

  // Projekty
  h = `<div class="dlazdice">${(d.projekty || []).map((p) => `<a href="/projekty/${esc(p.slozka)}/">${esc(p.nazev)}</a>`).join("")}</div>`;
  h += karta("ℹ️ Minie", `<p class="slabe">Data z domácích aplikací: ${esc(d.export_cas || "zatím nikdy")}</p>`);
  h += spotrebaKarta(d.spotreba);
  $("#projekty").innerHTML = h;

  // Rutiny
  $("#rutiny").innerHTML = ulohyKarty(d.ulohy);
}

// Spotřeba tokenů: podíl skupin, dny, nejdražší relace. Barvy podle skupiny, stejné ve všech grafech.
const BARVY = ["#2f6b4f", "#b4532a", "#3d6fa8", "#a8873d", "#7a4fa0", "#4f8f8f", "#8a8a8a"];
function spotrebaKarta(s) {
  if (!s) return karta("⚡ Spotřeba Minie", prazdne("Zatím nespočítáno (skripty/spotreba.py)."));
  const skupiny = s.skupiny.map(([k]) => k);
  const barva = (k) => BARVY[Math.min(skupiny.indexOf(k), BARVY.length - 1)];
  const pct = (v) => s.celkem ? Math.round((100 * v) / s.celkem) : 0;
  let h = `<p class="slabe">Posledních ${s.obdobi_dni} dní · spočítáno ${esc(s.vytvoreno.replace("T", " "))}</p>`;
  h += s.skupiny.map(([k, v]) => `<div class="pruh"><span>${esc(k)}</span><span class="vpravo">${pct(v)} %</span>
    <div class="pruh-pozadi"><div style="width:${pct(v)}%;background:${barva(k)}"></div></div></div>`).join("");
  const max = Math.max(...s.dny.map((d) => Object.entries(d).filter(([k]) => k !== "den").reduce((a, [, v]) => a + v, 0)), 0.01);
  h += `<h3>Po dnech</h3><div class="sloupce">${s.dny.map((d) => {
    const casti = Object.entries(d).filter(([k]) => k !== "den");
    const sum = casti.reduce((a, [, v]) => a + v, 0);
    return `<div class="sloupec" title="${esc(d.den)}: ${sum.toFixed(1)}"><div class="sloupec-telo" style="height:${(100 * sum) / max}%">${casti.map(([k, v]) => `<div style="flex:${v};background:${barva(k)}"></div>`).join("")}</div><span>${esc(d.den.slice(8))}.</span></div>`;
  }).join("")}</div>`;
  h += `<h3>Nejnáročnější relace</h3>` + s.relace.slice(0, 8).map((r) => `<div class="radek"><span>${esc(r.nazev)}</span>
    <span class="vpravo">${pct(r.vaha)} % · ${esc(Object.keys(r.modely).filter((m) => !m.startsWith("<")).join(", "))}</span></div>`).join("");
  h += `<p class="slabe">${esc(s.poznamka)}</p>`;
  return karta("⚡ Spotřeba Minie", h);
}

function ukaz() {
  const id = (location.hash || "#dnes").slice(1);
  document.querySelectorAll(".stranka").forEach((s) => (s.hidden = s.id !== id));
  document.querySelectorAll(".listy a").forEach((a) => a.classList.toggle("aktivni", a.getAttribute("href") === "#" + id));
  if (!document.getElementById(id)) location.hash = "#dnes";
}

async function nacti() {
  $("#datum").textContent = new Date().toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" });
  try {
    const r = await fetch("/api/prehled", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    stranky(await r.json());
  } catch (e) {
    $("#dnes").innerHTML = karta("Minie neodpovídá", prazdne("Appka se nespojila s Macem. Jsi doma, nebo v Tailscale?"), "varovani");
  }
  ukaz();
}

window.addEventListener("hashchange", ukaz);
$("#obnovit").addEventListener("click", nacti);
document.addEventListener("visibilitychange", () => { if (!document.hidden) nacti(); });
nacti();
