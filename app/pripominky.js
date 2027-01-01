/* Režim připomínek (Vojta 31. 12.): Ctrl+Shift+P kdekoli v appce, označit prvek nebo oblast, napsat poznámku, poslat Minii.
   Průhledná vrstva přes celé okno chytá myš, takže se v appce ani v rámečku projektu nic nespustí.
   Rozepsané drží localStorage, smažou se až po potvrzení serveru. POST /api/domov-pripominky → data/domov-pripominky.jsonl.
   Hodnoty z formulářů se nikam neposílají (viz textPrvku). Používá $, esc, ik, TEST z app.js. */
(() => {
  const KLIC = TEST ? "domov-pripominky-test" : "domov-pripominky", API = "/api/domov-pripominky" + (TEST ? "?test=1" : "");
  const MAX = 2000, FORM = "textarea,input,select,[contenteditable],script,style,iframe,canvas";
  let zap = false, vrstva, panel, sber = [], vyber = null, tah = null, nad = null, posila = false, hlaska = null, vlevo = false, predtim = null, odeslane = [];

  // ---------- Uložené rozepsané: { hotove: [připomínky], form: rozepsaná nebo null } ----------
  let zaloha = { hotove: [], form: null };
  function cti() {
    try { const x = JSON.parse(localStorage.getItem(KLIC)); if (x && Array.isArray(x.hotove)) zaloha = x; } catch (e) { /* platí to, co je v paměti */ }
    return zaloha;
  }
  function uloz(x) { zaloha = x; try { localStorage.setItem(KLIC, JSON.stringify(x)); } catch (e) { /* zůstane aspoň v paměti */ } }
  const noveId = () => `${Date.now().toString(36)}-${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const isoTed = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);

  // ---------- Prvek pod bodem, i uvnitř rámečku ze stejného původu ----------
  const dokument = (ramec) => { try { return ramec.contentDocument; } catch (e) { return null; } };
  function podBodem(x, y) {
    let el = document.elementsFromPoint(x, y).find((e) => !e.closest(".pripominky"));
    while (el && el.tagName === "IFRAME" && dokument(el)) {
      const r = el.getBoundingClientRect(); x -= r.left + el.clientLeft; y -= r.top + el.clientTop;
      const dal = dokument(el).elementFromPoint(x, y); if (!dal) break;
      el = dal;
    }
    return el ? el.closest("svg") || el : null;
  }
  const ramecPrvku = (el) => { try { return el.ownerDocument.defaultView.frameElement; } catch (e) { return null; } };
  function obdelnik(el) { // v souřadnicích okna appky
    const r = el.getBoundingClientRect(); let x = r.left, y = r.top;
    for (let f = ramecPrvku(el); f; f = ramecPrvku(f)) { const o = f.getBoundingClientRect(); x += o.left + f.clientLeft; y += o.top + f.clientTop; }
    return { x, y, sirka: r.width, vyska: r.height };
  }

  function orez(el, r) { // co odrolovalo z rámečku, neobtahuje hlavičku appky nad ním
    for (let f = ramecPrvku(el); f; f = ramecPrvku(f)) {
      const o = obdelnik(f), x = Math.max(r.x, o.x), y = Math.max(r.y, o.y);
      r = { x, y, sirka: Math.min(r.x + r.sirka, o.x + o.sirka) - x, vyska: Math.min(r.y + r.vyska, o.y + o.vyska) - y };
    }
    return r;
  }

  // ---------- Popis prvku ----------
  const cistyText = (t) => String(t || "").replace(/\s+/g, " ").trim();
  function textPrvku(el, oblast = null) {
    if (!oblast && el.matches(FORM)) return cistyText(el.getAttribute("aria-label") || (el.labels && el.labels[0] && el.labels[0].querySelector("span") || {}).textContent || el.placeholder || el.title).slice(0, 200);
    const w = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT), casti = []; let n, delka = 0;
    while (delka < 200 && (n = w.nextNode())) {
      const p = n.parentElement, t = cistyText(n.data);
      if (!t || !p || p.closest(FORM) || !p.getClientRects().length) continue;
      if (oblast) { const r = obdelnik(p); if (r.x > oblast.x + oblast.sirka || r.x + r.sirka < oblast.x || r.y > oblast.y + oblast.vyska || r.y + r.vyska < oblast.y) continue; }
      casti.push(t); delka += t.length + 1;
    }
    return (casti.join(" ") || cistyText(el.getAttribute("aria-label") || el.getAttribute("alt"))).slice(0, 200);
  }
  function selektor(el) {
    const doc = el.ownerDocument, jeden = (s) => { try { const v = doc.querySelectorAll(s); return v.length === 1 && v[0] === el; } catch (e) { return false; } };
    const obr = el.closest("[data-obrazovka]"), pred = obr && obr !== el ? `[data-obrazovka="${obr.dataset.obrazovka}"] ` : ""; // ať je z řádku hned vidět obrazovka
    let s = "";
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      let cast = e.tagName.toLowerCase();
      if (e.id) cast = "#" + CSS.escape(e.id);
      else if (e.dataset && e.dataset.obrazovka) cast = `[data-obrazovka="${CSS.escape(e.dataset.obrazovka)}"]`;
      else {
        cast += [...e.classList].slice(0, 3).map((c) => "." + CSS.escape(c)).join("");
        const stejne = e.parentElement ? [...e.parentElement.children].filter((x) => x.tagName === e.tagName) : [];
        if (stejne.length > 1) cast += `:nth-of-type(${stejne.indexOf(e) + 1})`;
      }
      s = s ? `${cast} > ${s}` : cast;
      if (e === obr) return s;
      if (jeden(pred + s)) return pred + s;
    }
    return s;
  }
  function nadpisBloku(el) {
    for (let e = el; e; e = e.parentElement || ramecPrvku(e)) { const h = e.matches("section,details,main,article,body,.karta,.list") && e.querySelector("h1,h2,h3,summary"); if (h) return cistyText(h.textContent).slice(0, 100); }
    return "";
  }
  const cislo1 = (n) => Math.round(n);
  function popis(el, oblast) {
    const r = oblast || obdelnik(el), w = el.ownerDocument.defaultView, o = obdelnik(el);
    return {
      stranka: location.hash || "#prehled", nazev: document.title.replace(/ · Domov$/, ""), ramec: w === window ? null : w.location.pathname + w.location.hash,
      druh: oblast ? "oblast" : "prvek",
      prvek: { selektor: selektor(el).slice(0, 600), znacka: el.tagName.toLowerCase(), text: textPrvku(el, oblast), blok: nadpisBloku(el) },
      poloha: { x: cislo1(r.x), y: cislo1(r.y), sirka: cislo1(r.sirka), vyska: cislo1(r.vyska), rolovani: cislo1(w.scrollY) },
      okno: { sirka: innerWidth, vyska: innerHeight, meritko: devicePixelRatio, tmavy: matchMedia("(prefers-color-scheme: dark)").matches },
      posun: oblast ? { x: cislo1(r.x - o.x), y: cislo1(r.y - o.y) } : null, // jen pro kreslení, server ho neukládá
    };
  }
  function najdi(p) { // prvek rozepsané připomínky po obnovení stránky nebo překreslení
    if (!p || p.stranka !== (location.hash || "#prehled")) return null;
    let doc = document;
    if (p.ramec) { const r = $("[data-ramec]"); doc = r && dokument(r); try { if (!doc || p.ramec.split("#")[0] !== doc.location.pathname) return null; } catch (e) { return null; } }
    try { return doc.querySelector(p.prvek.selektor); } catch (e) { return null; }
  }

  // ---------- Kreslení ----------
  function obtahni(cil, r) {
    cil.hidden = !r || r.sirka < 1 || r.vyska < 1; if (cil.hidden) return;
    Object.assign(cil.style, { left: r.x + "px", top: r.y + "px", width: r.sirka + "px", height: r.vyska + "px" });
  }
  let ceka = false;
  function prekresli() { if (ceka || !zap) return; ceka = true; requestAnimationFrame(() => { ceka = false; if (zap) obrysy(); }); }
  function obrysy() {
    const f = cti().form;
    if (f && !(vyber && vyber.isConnected)) vyber = najdi(f);
    let r = null;
    if (f && vyber && vyber.isConnected && f.stranka === (location.hash || "#prehled")) { r = obdelnik(vyber); if (f.posun) r = { x: r.x + f.posun.x, y: r.y + f.posun.y, sirka: f.poloha.sirka, vyska: f.poloha.vyska }; r = orez(vyber, r); }
    obtahni($("[data-vybrany]", vrstva), tah && tah.r ? null : r);
    obtahni($("[data-nad]", vrstva), tah && tah.r ? tah.r : nad && nad.isConnected ? orez(nad, obdelnik(nad)) : null);
  }
  const STAVY = { prijato: ["", "přijato"], pracuje: ["aktivni", "pracuje se"], hotovo: ["ok", "hotovo"], zamitnuto: ["", "nebude"] };
  function kresli(fokus = false) {
    const { hotove, form } = cti(), upravuje = form && hotove.some((p) => p.id === form.id);
    const hlava = `<h2>${ik("upravit")}Připomínky<button class="tlacitko ikonove" type="button" data-p="strana" aria-label="Přesunout panel na druhou stranu">${ik(vlevo ? "dal" : "zpet")}</button><button class="tlacitko ikonove" type="button" data-p="zavrit" aria-label="Zavřít režim připomínek">${ik("zavrit")}</button></h2>`;
    const zprava = hlaska ? `<div class="hlaska ${hlaska[0]}" role="status">${ik(hlaska[0] === "ok" ? "hotovo" : "chyba")}<span>${esc(hlaska[1])}</span></div>` : "";
    if (form) {
      panel.innerHTML = hlava + `<p class="co na-dva-radky">${esc(form.prvek.text || (form.druh === "oblast" ? "Oblast" : form.prvek.znacka))}</p>
        <label class="pole"><span>Co se má změnit</span><textarea rows="4" maxlength="${MAX}" data-p-text></textarea></label>
        <div class="tl"><button class="tlacitko hlavni" type="button" data-p="ulozit">Uložit</button><button class="tlacitko" type="button" data-p="zrusit">Zrušit</button>${upravuje ? '<button class="tlacitko nebezpecne" type="button" data-p="smazat">Smazat</button>' : ""}</div>`;
      const t = $("[data-p-text]", panel); t.value = form.poznamka || ""; $('[data-p="ulozit"]', panel).disabled = !t.value.trim();
      if (fokus) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); }
      return;
    }
    panel.innerHTML = hlava + zprava + (hotove.length ? "" : "<p>Klikni na prvek, nebo táhni přes oblast.</p>")
      + hotove.map((p) => `<button class="radek" type="button" data-p="upravit" data-id="${esc(p.id)}"${posila ? " disabled" : ""}><span class="na-dva-radky">${esc(p.poznamka)}</span><span class="vpravo">${esc(p.nazev)}</span></button>`).join("")
      + (hotove.length ? `<button class="tlacitko hlavni plne" type="button" data-p="odeslat"${posila ? " disabled" : ""}>${posila ? "Odesílám…" : `Odeslat vše (${hotove.length})`}</button>` : "")
      + (odeslane.length ? `<details${kresli.otevreno ? " open" : ""}><summary>Odeslané (${odeslane.length})</summary>${odeslane.map((p) => { const s = STAVY[p.stav] || STAVY.prijato; return `<div class="radek"><span class="na-dva-radky">${esc(p.poznamka)}</span><span class="stitek ${s[0]}">${s[0] === "ok" ? '<span class="tecka"></span>' : ""}${s[1]}</span></div>`; }).join("")}</details>` : "");
    const d = $("details", panel); if (d) d.ontoggle = () => (kresli.otevreno = d.open);
    if (fokus) panel.focus({ preventScroll: true });
  }

  // ---------- Zapnout, vypnout ----------
  function postav() {
    const k = Object.assign(document.createElement("div"), { className: "pripominky" });
    k.innerHTML = '<div class="vrstva"><div class="obrys" data-nad hidden></div><div class="obrys vybrany" data-vybrany hidden></div></div><section class="karta panel" role="dialog" aria-label="Režim připomínek" tabindex="-1"></section>';
    document.body.append(k); vrstva = $(".vrstva", k); panel = $(".panel", k);
    vrstva.addEventListener("pointerdown", (ev) => { if (ev.button !== 0 || posila) return; ev.preventDefault(); vrstva.setPointerCapture(ev.pointerId); tah = { x: ev.clientX, y: ev.clientY, r: null }; });
    vrstva.addEventListener("pointermove", (ev) => {
      if (tah) {
        if (tah.r || Math.hypot(ev.clientX - tah.x, ev.clientY - tah.y) > 6) tah.r = { x: Math.min(tah.x, ev.clientX), y: Math.min(tah.y, ev.clientY), sirka: Math.abs(ev.clientX - tah.x), vyska: Math.abs(ev.clientY - tah.y) };
      } else nad = podBodem(ev.clientX, ev.clientY);
      prekresli();
    });
    vrstva.addEventListener("pointerup", (ev) => {
      if (!tah) return;
      const r = tah.r && tah.r.sirka > 6 && tah.r.vyska > 6 ? tah.r : null, el = r ? kolem(r) : podBodem(ev.clientX, ev.clientY);
      tah = null; if (el) vybral(el, r);
    });
    vrstva.addEventListener("pointercancel", () => { tah = null; prekresli(); });
    vrstva.addEventListener("pointerleave", () => { if (!tah) { nad = null; prekresli(); } });
    vrstva.addEventListener("contextmenu", (ev) => ev.preventDefault());
    vrstva.addEventListener("wheel", (ev) => { // kolečko roluje to, co je pod vrstvou, i v rámečku
      if (ev.ctrlKey) return; ev.preventDefault();
      const nasob = ev.deltaMode === 1 ? 20 : ev.deltaMode === 2 ? innerHeight : 1, dx = ev.deltaX * nasob, dy = ev.deltaY * nasob;
      for (let e = podBodem(ev.clientX, ev.clientY); e; e = e.parentElement || ramecPrvku(e)) {
        const koren = e === e.ownerDocument.documentElement, s = koren ? e.ownerDocument.scrollingElement : e;
        if (!koren && (e === e.ownerDocument.body || !/auto|scroll/.test(((c) => c.overflowY + c.overflowX)(e.ownerDocument.defaultView.getComputedStyle(e))))) continue;
        const x = s.scrollLeft, y = s.scrollTop; s.scrollLeft += dx; s.scrollTop += dy;
        if (s.scrollLeft !== x || s.scrollTop !== y) break;
      }
      nad = podBodem(ev.clientX, ev.clientY); prekresli();
    }, { passive: false });
    panel.addEventListener("click", klik);
    panel.addEventListener("input", (ev) => { const x = cti(); if (!x.form) return; x.form.poznamka = ev.target.value; uloz(x); $('[data-p="ulozit"]', panel).disabled = !ev.target.value.trim(); });
  }
  function kolem(r) { // nejmenší prvek, do kterého se oblast vejde
    let el = podBodem(r.x + r.sirka / 2, r.y + r.vyska / 2);
    for (; el; el = el.parentElement || ramecPrvku(el)) { const o = obdelnik(el); if (o.x <= r.x + 1 && o.y <= r.y + 1 && o.x + o.sirka >= r.x + r.sirka - 1 && o.y + o.vyska >= r.y + r.vyska - 1) return el; }
    return document.body;
  }
  function vybral(el, oblast) { // nový výběr; rozepsaný text u změny výběru zůstane
    const x = cti(), f = x.form;
    x.form = { id: f ? f.id : noveId(), vytvoreno: f ? f.vytvoreno : isoTed(), poznamka: f ? f.poznamka : "", ...popis(el, oblast) };
    uloz(x); vyber = el; nad = null; hlaska = null;
    kresli(true);
    // Panel nesmí zakrýt to, co je vybrané
    const r = oblast || obdelnik(el), p = panel.getBoundingClientRect();
    if (r.sirka < innerWidth / 2 && r.x < p.right && r.x + r.sirka > p.left && r.y + r.vyska > p.top && r.y < p.bottom) { strana(); kresli(true); }
    obrysy();
  }
  function strana() { vlevo = !vlevo; panel.classList.toggle("vlevo", vlevo); }
  function prepni(na) {
    if (na === zap) return;
    if (na && !panel) postav();
    zap = na; panel.parentElement.hidden = !na; tah = nad = vyber = hlaska = null;
    if (na) { predtim = document.activeElement; if (predtim && predtim.tagName === "IFRAME") predtim.blur(); kresli(true); obrysy(); nactiStavy(); }
    else if (predtim && predtim.isConnected) predtim.focus({ preventScroll: true });
  }
  async function nactiStavy() {
    try { const o = await fetch(API, { cache: "no-store" }); if (!o.ok) return; odeslane = (await o.json()).pripominky || []; if (zap && !cti().form) kresli(); } catch (e) { /* stav je navíc, bez něj se dá psát dál */ }
  }

  // ---------- Panel ----------
  function klik(ev) {
    const b = ev.target.closest("[data-p]"); if (!b) return;
    const x = cti(), f = x.form, co = b.dataset.p;
    if (co === "zavrit") return prepni(false);
    if (co === "strana") { strana(); return kresli(!!f); }
    if (co === "upravit") { const p = x.hotove.find((y) => y.id === b.dataset.id); if (!p) return kresli(); x.form = { ...p }; vyber = null; }
    if (co === "ulozit") return ulozit();
    if (co === "zrusit") x.form = vyber = null;
    if (co === "smazat") { x.hotove = x.hotove.filter((p) => p.id !== f.id); x.form = vyber = null; }
    if (co === "odeslat") return odeslat();
    hlaska = null; uloz(x); kresli(true); obrysy();
  }
  function ulozit() {
    const x = cti(), f = x.form; if (!f || !f.poznamka.trim()) return;
    f.poznamka = f.poznamka.trim();
    const i = x.hotove.findIndex((p) => p.id === f.id); if (i < 0) x.hotove.push(f); else x.hotove[i] = f;
    x.form = vyber = null; hlaska = null; uloz(x); kresli(true); obrysy();
  }
  async function odeslat() {
    if (posila) return;
    posila = true; hlaska = null; kresli();
    let ok = 0, chyba = "";
    const fronta = cti().hotove.slice();
    for (let i = 0; i < fronta.length && !chyba; i += 5) { // po pěti, ať se vejdou do limitu serveru; id brání zdvojení při opakování
      const davka = fronta.slice(i, i + 5).map(({ posun, ...p }) => p), stop = new AbortController(), limit = setTimeout(() => stop.abort(), 20000);
      try {
        const o = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pripominky: davka }), signal: stop.signal });
        const d = await o.json().catch(() => ({}));
        if (!o.ok || !Array.isArray(d.ulozeno)) chyba = d.chyba || "server je neuložil";
        else { const x = cti(); x.hotove = x.hotove.filter((p) => !d.ulozeno.includes(p.id)); uloz(x); ok += d.ulozeno.length; if (d.ulozeno.length < davka.length) chyba = "část server neuložil"; }
      } catch (e) { chyba = "Mac neodpovídá"; }
      clearTimeout(limit);
    }
    posila = false;
    hlaska = chyba ? ["chyba", `Neodesláno: ${chyba}. Poznámky tu zůstaly.`] : ["ok", ok === 1 ? "Minie má 1 připomínku." : `Minie má ${ok} ${ok < 5 ? "připomínky" : "připomínek"}.`];
    if (zap) { if (!cti().form) kresli(true); nactiStavy(); } else toast(hlaska[1], chyba ? "chyba" : "hotovo");
  }

  // ---------- Klávesy: v appce i v rámečcích; v režimu se ke stránce nedostane nic než rolování ----------
  function klavesa(ev) {
    if (ev.ctrlKey && ev.shiftKey && !ev.altKey && !ev.metaKey && ev.code === "KeyP") { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat) prepni(!zap); return; }
    if (!zap) return;
    const vPanelu = ev.target && ev.target.nodeType === 1 && panel.contains(ev.target);
    if (ev.key === "Escape") { if (ev.isComposing) return; ev.preventDefault(); ev.stopImmediatePropagation(); prepni(false); return; }
    if (vPanelu) {
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey) && ev.target.matches("[data-p-text]")) { ev.preventDefault(); ulozit(); }
      if (ev.key === "Tab") { const p = [...panel.querySelectorAll("button:not([disabled]),textarea,summary")], i = p.indexOf(ev.target), dal = ev.shiftKey ? i <= 0 : i === p.length - 1; if (dal && p.length) { ev.preventDefault(); p[ev.shiftKey ? p.length - 1 : 0].focus(); } }
      ev.stopPropagation(); return;
    }
    if (ev.metaKey || ev.ctrlKey || ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(ev.key)) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (ev.key === "Tab") panel.focus();
  }
  function pripoj(w) {
    try { w.addEventListener("keydown", klavesa, true); w.addEventListener("scroll", prekresli, { capture: true, passive: true });
      if (w !== window) w.document.addEventListener("load", priNacteni, true);
      w.document.querySelectorAll("iframe").forEach((r) => pripoj(r.contentWindow)); } catch (e) { /* jiný původ */ }
  }
  const priNacteni = (ev) => { if (ev.target.tagName === "IFRAME") { pripoj(ev.target.contentWindow); prekresli(); } };
  document.addEventListener("load", priNacteni, true);
  pripoj(window);
  addEventListener("resize", prekresli);
  addEventListener("hashchange", () => { nad = vyber = null; prekresli(); });
  addEventListener("storage", (ev) => { if (ev.key === KLIC && zap && !cti().form) kresli(); });
})();
