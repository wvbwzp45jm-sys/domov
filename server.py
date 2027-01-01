#!/usr/bin/python3 -I
"""Domov: rodinná appka Minie. Server jen ze standardní knihovny Pythonu.

Skoro jen čte. Data bere z ~/minie (stav/, data/, projekty/). Zapisuje jen čtyři věci:
odškrtnutí úkolu v data/ukoly-vojta.md (POST /api/ukol), knižní nákupy v data/knihy.json (POST /api/knihy)
frontu odškrtnutí a přidání do sdílených Připomínek data/pripominky-fronta.jsonl (POST /api/pripominka, do Připomínek
ji zapisuje až rutina cz.minie.pripominky, featura 1 a 2 Továrny) a hlášení ze Soutěží data/souteze-hlaseni.jsonl
(POST /api/souteze, Odesláno / Vynechat / Uplatněno; do trackeru je přepíše relace Soutěže, featura 3 a 5)
a připomínky k appce data/domov-pripominky.jsonl (POST /api/domov-pripominky, režim připomínek).
Přehled úloh a rutin čte stav/ulohy.json, plisty cz.minie.*, logy rutin (jen čas a kód konce)
a `launchctl list`; trezor jen pingne na /api/version.
Servíruje jen soubory z povoleného seznamu (appka, vybrané projekty, design systém), nic z trezoru, rodiny ani logů.
Výchozí adresa 127.0.0.1:8765. Do telefonů později přes Tailscale (viz NAVRH.md).
"""
import datetime, email.utils, fcntl, glob, gzip, http.server, json, os, re, sys, threading, unicodedata, urllib.parse, uuid

MINIE = os.path.expanduser(os.environ.get("MINIE", "~/minie"))
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
HOST = os.environ.get("DOMOV_HOST", "127.0.0.1")
PORT = int(os.environ.get("DOMOV_PORT", "8765"))

# Projekty, které appka smí ukázat (složka v ~/minie/projekty → název dlaždice).
PROJEKTY = {
    "rodokmen": "Rodokmen Bruků",
    # Předci Aničky a dům Vendryně 573 (Vojta 24. 12.); dlaždice se ukáže, až bude sestavený web/dist-domov
    "rodokmen-fucik": "Rodokmen Fučíků",
    "dum-puchlovice": "Puchlovice",
    "dum-vendryne": "Vendryně 573",
    "knizni-nakupy": "Knihy",
    "lego-hlidac": "LEGO",
    "domacnost": "Návody k domu",
    # Klikací náhledy směrů z Továrny (Vojta 16. 12., volba 5a); jen ve Víc, ne na Přehledu
    "tovarna": "Náhledy",
    # Živá ukázka design systému Smaragd (Vojta 18. 12.); servíruje se jen složka ukazka/
    "design-system": "Design systém",
    # Diagram továren a agentů (Vojta 18. 12.): stránka ~/minie/projekty/tymy/, data z /api/tymy
    "tymy": "Týmy a agenti",
    # Plán Továrny (Vojta 19. 12.): kdy co Továrna udělá, čas jde přepsat; data /api/plan
    "tovarna-plan": "Plán Továrny", "plany": "Plány",
    # Plán rodokmenu a Dějin domu (Vojta 19. 12.): co dělá která směna; data /api/plan?plan=rodokmen
    "rodokmen-plan": "Plán rodokmenu",
}

# Rodinný design systém (Smaragd): servíruje se jen ke čtení a jen tyhle typy souborů.
DESIGN = os.path.join(MINIE, "projekty", "design-system")
# Projekty, jejichž stránka není přímo ve složce projektu (sestavený web).
# Rodokmen: Astro web sestavený s base /projekty/rodokmen/ do web/dist-domov.
KORENY = {"rodokmen": os.path.join("web", "dist-domov"),
          "rodokmen-fucik": os.path.join("web", "dist-domov"),  # base /projekty/rodokmen-fucik/
          "dum-vendryne": os.path.join("web", "dist-domov"),  # base /projekty/dum-vendryne/
          # Dějiny domu: sestavení s base /projekty/dum-puchlovice/ (npm run build:domov v relaci Dějiny domu)
          "dum-puchlovice": os.path.join("web", "dist-domov"),
          # Továrna: servíruje se jen složka nahledy/, ne zadání a návrhy vedle ní
          "tovarna": "nahledy",
          "design-system": "ukazka"}
# Počet na dlaždici: kolik podsložek má sestavený web (osoby v rodokmenu, domy v Puchlovicích).
POCTY = {"rodokmen": "osoba", "rodokmen-fucik": "osoba", "dum-puchlovice": "dum", "dum-vendryne": "dum"}


def koren_projektu(k):
    return os.path.join(MINIE, "projekty", k, KORENY.get(k, ""))
DESIGN_PRIPONY = (".css", ".woff2", ".svg", ".png", ".html")


def cti(rel, max_bytes=200_000):
    p = os.path.join(MINIE, rel)
    try:
        with open(p, "r", encoding="utf-8", errors="replace") as f:
            return f.read(max_bytes)
    except OSError:
        return None


def zmeneno(rel):
    try:
        return datetime.datetime.fromtimestamp(os.path.getmtime(os.path.join(MINIE, rel))).isoformat(timespec="minutes")
    except OSError:
        return None


# Seznamy z Připomínek, které do společné appky nepatří (Vojtova práce, CLAUDE.md pravidlo 5).
SKRYTE_SEZNAMY = {"FlashSport"}


def pripominky():
    text = cti("stav/pripominky.txt") or ""
    seznamy, akt = [], None
    for radek in text.splitlines():
        if radek.startswith("## "):
            akt = {"nazev": radek[3:].strip(), "polozky": []}
            if akt["nazev"] in SKRYTE_SEZNAMY:
                akt = None
                continue
            seznamy.append(akt)
        elif radek.startswith("- ") and akt is not None:
            t = radek[2:].strip()
            m = re.search(r"\(termín ([^)]+)\)", t)
            akt["polozky"].append({
                "text": re.sub(r"\s*\(termín [^)]+\)\s*(PROŠLÉ)?", "", t).strip(),
                "termin": m.group(1) if m else None,
                "proslo": t.endswith("PROŠLÉ"),
            })
    # Featura 1: identifikátor položky (ZCKIDENTIFIER) z stav/pripominky.json, jen u seznamů, kam smí appka zapsat.
    ids, opak = {}, _opakovane()
    for p in pripominky_export():
        if p.get("id") and p.get("seznam") in POVOLENE_SEZNAMY:
            ids.setdefault((p.get("seznam"), str(p.get("nazev") or "").strip(), p.get("termin")), []).append(p["id"])
    for s in seznamy:
        for x in s["polozky"]:
            k = ids.get((s["nazev"], x["text"], x["termin"]))
            if k:
                x["id"] = k.pop(0)
                if je_opakovana(x["id"], opak):
                    x["opakovana"] = True  # pojistka: odškrtnout až po Vojtově testu (pripominky-opakovane-ok)
    return seznamy


# ---------- Připomínky: odškrtnutí z Domova (featura 1, FEATURY.md Továrny) ----------
# Server jen přidá řádek do fronty data/pripominky-fronta.jsonl. Do Připomínek ho zapíše rutina
# cz.minie.pripominky (skripty/pripominky_zapis.py, AppleScript s textem jen v argv) a pak obnoví
# stav/pripominky.txt a stav/pripominky.json. Výsledky a chyby rutiny jsou v stav/pripominky-zapis.json.
POVOLENE_SEZNAMY = {"Domácí práce", "Opravit", "Nákupy"}
FRONTA = "data/pripominky-fronta.jsonl"
FRONTA_MAX = 200  # víc čekajících řádků = rutina neběží, další zápis se odmítne
ID_PRIPOMINKY = re.compile(r"^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$")
RUTINA_PRIPOMINKY = os.path.expanduser("~/Library/LaunchAgents/cz.minie.pripominky.plist")


def _json_soubor(rel, max_bytes=2_000_000):
    t = cti(rel, max_bytes)
    try:
        d = json.loads(t) if t else {}
    except ValueError:
        d = {}
    return d if isinstance(d, dict) else {}


# Pojistka (vedoucí 17. 12.): opakované připomínky jdou odškrtnout, až Vojta potvrdí kritérium 3 a vedoucí
# založí ~/minie/stav/pripominky-opakovane-ok. Když export opakování nezná (starší pripominky.py), bere se
# každá položka jako opakovaná.
OPAKOVANE_OK = "stav/pripominky-opakovane-ok"


def opakovane_povoleno():
    return os.path.exists(os.path.join(MINIE, OPAKOVANE_OK))


def _opakovane():
    """(zjištěno, {id opakovaných}) z stav/pripominky.json."""
    d = _json_soubor("stav/pripominky.json")
    return d.get("opakovani_zjisteno") is True, {p.get("id") for p in d.get("polozky") or [] if isinstance(p, dict) and p.get("opakovana")}


def je_opakovana(ident, opak=None):
    zjisteno, ids = opak or _opakovane()
    return not zjisteno or ident in ids


def pripominky_export():
    """stav/pripominky.json (skripty/pripominky.py --json): [{id, seznam, nazev, titulek, rodic, termin, proslo}]."""
    pol = _json_soubor("stav/pripominky.json").get("polozky")
    return [p for p in pol if isinstance(p, dict)] if isinstance(pol, list) else []


def _fronta_radky():
    out = []
    for r in (cti(FRONTA, 1_000_000) or "").splitlines():
        try:
            x = json.loads(r)
        except ValueError:
            continue
        if isinstance(x, dict):
            out.append(x)
    return out


def pripominky_fronta():
    """Čekající a chybné operace pro appku. Pořadí: konečné chyby, právě zapisované, fronta (poslední vyhrává)."""
    z = _json_soubor("stav/pripominky-zapis.json", 500_000)
    platne = {p.get("id") for p in pripominky_export()}
    pole = ("op", "seznam", "id", "klic", "text", "cas")
    out = []
    for x in z.get("chyby") or []:
        # položka, která už v Připomínkách není, chybu neukazuje; nepřidaná položka (featura 2) id nemá, ukazuje se 24 h
        if isinstance(x, dict) and (x.get("id") in platne or (x.get("op") == "pridat" and x.get("klic"))):
            out.append(dict({k: x.get(k) for k in pole}, stav="chyba", znovu=False))
    for x in z.get("probiha") or []:
        if isinstance(x, dict):
            out.append(dict({k: x.get(k) for k in pole}, stav="ceka"))
    for x in _fronta_radky():
        # chyba ve frontě = rutina to zkusí znovu (nejvýš 3×, bez povolení až 24 h)
        out.append(dict({k: x.get(k) for k in pole}, stav="chyba" if x.get("chyba") else "ceka", znovu=bool(x.get("chyba"))))
    return out


def pripominky_zapis_zapnuty():
    """Odškrtávání v appce se zapne samo, až schvalovač nainstaluje rutinu a ta ověří, že AppleScript id = ZCKIDENTIFIER."""
    return os.path.isfile(RUTINA_PRIPOMINKY) and bool(re.match(r"^\S+ ano:", cti("stav/pripominky-overeni.txt", 2000) or ""))


# ---------- Featura 2: Přidat na nákup (FEATURY.md Továrny, oddíl 2) ----------
# Jen seznam Nákupy, text 1–80 znaků na 1 řádek. Text jde do AppleScriptu rutiny jen jako argument (on run argv),
# navíc se tady (i v rutině) odmítnou znaky a slova, která v nákupu nemají co dělat a patří k AppleScriptu nebo shellu.
# Řádek fronty: {op: "pridat", seznam, klic, text, cas}; „Vrátit“ = {op: "zrusit", seznam, klic}: dokud řádek čeká
# ve frontě, server ho z ní rovnou vyjme, jinak ho rutina po zápisu odškrtne (nic nemaže).
# Appka přidávání ukáže, až rutina ohlásí, že ho umí (stav/pripominky-zapis.json "umi"), jinak by starší rutina
# řádek zahodila.
PRIDAT_SEZNAM = "Nákupy"
PRIDAT_MAX = 80
KLIC_PRIDANI = re.compile(r"^[0-9a-f]{32}$")
PRIDAT_ZAKAZANO = re.compile(r'["\\«»¬`]|do\s+shell\s+script|tell\s+application|run\s+script|osascript|on\s+run|end\s+tell', re.I)


def pripominky_pridat_zapnuty():
    umi = _json_soubor("stav/pripominky-zapis.json", 500_000).get("umi")
    return pripominky_zapis_zapnuty() and isinstance(umi, list) and "pridat" in umi


def pripominky_odlozit_zapnuty():
    """Smaragd 2.4 (D33): Odložit v appce, až to rutina Připomínek umí (op odlozit v "umi")."""
    umi = _json_soubor("stav/pripominky-zapis.json", 500_000).get("umi")
    return pripominky_zapis_zapnuty() and isinstance(umi, list) and "odlozit" in umi


NA_TERMIN = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")


def text_nakupu(text):
    """Oříznutý text, nebo None. 1–80 znaků, 1 řádek, bez řídicích znaků a bez AppleScriptu."""
    if not isinstance(text, str) or re.search(r"[\r\n\u2028\u2029]", text):
        return None
    t = re.sub(r"[ \t]+", " ", text.strip())
    if not t or len(t) > PRIDAT_MAX or PRIDAT_ZAKAZANO.search(t):
        return None
    if any(unicodedata.category(c) in ("Cc", "Zl", "Zp") for c in t):  # nový řádek, tabulátor, \u2028…
        return None
    return t


def _norm(t):
    """Pro hlídání duplicit: bez velikosti písmen, emoji a nadbytečných mezer („test domova MLÉKO 🥛“ = „Test Domova mléko“)."""
    t = unicodedata.normalize("NFC", str(t or ""))
    t = "".join(c for c in t if unicodedata.category(c) not in ("So", "Sk", "Cf", "Cs") and c not in "\ufe0e\ufe0f\u20e3")
    return re.sub(r"\s+", " ", t).strip().casefold()


def _v_nakupech(text):
    """Je text už v Nákupech (poslední export), nebo čeká na přidání (fronta, právě zapisované)?"""
    n = _norm(text)
    for s in pripominky():
        if s["nazev"] == PRIDAT_SEZNAM and any(_norm(x["text"]) == n or _norm(x["text"].split(" › ")[-1]) == n for x in s["polozky"]):
            return True
    if any(p.get("seznam") == PRIDAT_SEZNAM and _norm(p.get("nazev")) == n for p in pripominky_export()):
        return True
    z = _json_soubor("stav/pripominky-zapis.json", 500_000)
    zrusene = {x.get("klic") for x in _fronta_radky() if x.get("op") == "zrusit"}
    return any(isinstance(x, dict) and x.get("op") == "pridat" and x.get("klic") not in zrusene and _norm(x.get("text")) == n
               for x in _fronta_radky() + list(z.get("probiha") or []))


def pridani_do_fronty(d, test=False):
    """Featura 2: op pridat / zrusit. Vrací (řádek, None), nebo (None, chyba); chyba „duplicita“ = už v Nákupech je."""
    op, seznam = d.get("op"), d.get("seznam")
    if seznam != PRIDAT_SEZNAM:
        return None, "přidávat jde jen do Nákupů"
    if not test and not pripominky_pridat_zapnuty():
        return None, "přidávání do Nákupů zatím není zapnuté"
    ted = datetime.datetime.now().isoformat(timespec="seconds")
    p = os.path.join(MINIE, FRONTA)
    if op == "zrusit":
        klic = d.get("klic")
        if not isinstance(klic, str) or not KLIC_PRIDANI.match(klic):
            return None, "neplatný klíč"
        if test:
            return {"op": "zrusit", "seznam": seznam, "klic": klic, "cas": ted}, None
        with ZAMEK, open(p + ".lock", "w") as zamek:
            fcntl.flock(zamek, fcntl.LOCK_EX)
            radky = _fronta_radky()
            if any(x.get("op") == "pridat" and x.get("klic") == klic for x in radky):
                # ještě nezapsané: jen vyjmout z fronty, do Připomínek se nic nedostane
                with open(p + ".tmp", "w", encoding="utf-8") as f:
                    for x in radky:
                        if not (x.get("klic") == klic and x.get("op") == "pridat"):
                            f.write(json.dumps(x, ensure_ascii=False) + "\n")
                os.replace(p + ".tmp", p)
                return {"op": "zrusit", "seznam": seznam, "klic": klic, "cas": ted, "hned": True}, None
            z = _json_soubor("stav/pripominky-zapis.json", 500_000)
            znamy = [x for x in list(z.get("probiha") or []) + list(z.get("pridane") or [])
                     if isinstance(x, dict) and x.get("op") == "pridat" and x.get("klic") == klic]
            if not znamy:
                return None, "přidání neznám"
            if len(radky) >= FRONTA_MAX:
                return None, "fronta je plná, rutina asi neběží"
            radek = {"op": "zrusit", "seznam": seznam, "klic": klic, "text": str(znamy[-1].get("text") or "")[:PRIDAT_MAX], "cas": ted}
            with open(p, "a", encoding="utf-8") as f:
                f.write(json.dumps(radek, ensure_ascii=False) + "\n")
        return radek, None
    text = text_nakupu(d.get("text"))
    if text is None:
        return None, "neplatný text"
    if _v_nakupech(text):
        return None, "duplicita"
    radek = {"op": "pridat", "seznam": seznam, "klic": uuid.uuid4().hex, "text": text, "cas": ted}
    if test:
        return radek, None
    with ZAMEK, open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        if len(_fronta_radky()) >= FRONTA_MAX:
            return None, "fronta je plná, rutina asi neběží"
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps(radek, ensure_ascii=False) + "\n")
    return radek, None


def pripominka_do_fronty(d, test=False):
    """Ověří požadavek z appky a přidá řádek do fronty. Vrací (řádek, None), nebo (None, chyba).
    test=True vše ověří, ale nic nezapíše."""
    if not isinstance(d, dict):
        return None, "neplatný požadavek"
    if d.get("op") in ("pridat", "zrusit"):
        return pridani_do_fronty(d, test)
    op, seznam, ident, text = d.get("op"), d.get("seznam"), d.get("id"), d.get("text")
    if op not in ("hotovo", "vratit", "odlozit"):
        return None, "neznámá operace"
    na = None
    if op == "odlozit":  # Smaragd 2.4 (D33): nový termín s časem, nejvýš rok dopředu, ne do minulosti
        if not test and not pripominky_odlozit_zapnuty():
            return None, "odkládání zatím není zapnuté"
        na = d.get("na")
        try:
            t = datetime.datetime.strptime(na, "%Y-%m-%dT%H:%M") if isinstance(na, str) and NA_TERMIN.match(na) else None
        except ValueError:
            t = None
        if not t:
            return None, "neplatný termín"
        if t < datetime.datetime.now() - datetime.timedelta(days=1) or t > datetime.datetime.now() + datetime.timedelta(days=366):
            return None, "termín mimo rozsah"
    if seznam not in POVOLENE_SEZNAMY:
        return None, "do tohoto seznamu Domov nezapisuje"
    if not isinstance(ident, str) or not ID_PRIPOMINKY.match(ident):
        return None, "neplatné id"
    if not isinstance(text, str) or not text.strip() or len(text) > 200 or re.search(r"[\r\n\u2028\u2029]", text):
        return None, "neplatný text"
    znamy = [p for p in pripominky_export() if p.get("id") == ident and p.get("seznam") == seznam]
    if not znamy and op == "vratit":  # Vrátit smí i položku, kterou rutina mezitím odškrtla a export ji už nemá
        z = _json_soubor("stav/pripominky-zapis.json", 500_000)
        znamy = [x for x in _fronta_radky() + list(z.get("probiha") or []) + list(z.get("posledni") or [])
                 if isinstance(x, dict) and x.get("id") == ident and x.get("seznam") == seznam]
    if not znamy:
        return None, "položka v Připomínkách není"
    if not opakovane_povoleno() and je_opakovana(ident):
        return None, "opakovanou připomínku zatím odškrtni v Připomínkách"
    radek = {"op": op, "seznam": seznam, "id": ident, "text": text.strip(),
             "titulek": str(znamy[-1].get("titulek") or "")[:300], "termin": znamy[-1].get("termin"),
             "cas": datetime.datetime.now().isoformat(timespec="seconds")}
    if na:
        radek["na"] = na
    if test:
        return radek, None
    p = os.path.join(MINIE, FRONTA)
    with ZAMEK, open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        if len(_fronta_radky()) >= FRONTA_MAX:
            return None, "fronta je plná, rutina asi neběží"
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps(radek, ensure_ascii=False) + "\n")
    return radek, None


def tv():
    text = cti("data/ceny/tv-sony.md") or ""
    radky = [r for r in text.splitlines() if re.match(r"- \d{4}-\d{2}-\d{2}", r)]
    if not radky:
        return None
    casti = [c.strip() for c in radky[-1][2:].split("|")]
    return {"datum": casti[0], "polozky": casti[1:], "pocet_mereni": len(radky)}


def lego():
    try:
        with open(os.path.join(MINIE, "projekty/lego-hlidac/data.json"), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        return None
    deals = sorted((i for i in d.get("items", []) if i.get("profit") and i.get("profit") > 0 and not i.get("skip")),
                   key=lambda i: i["profit"], reverse=True)[:5]
    return {
        "aktualizace": (datetime.datetime.fromtimestamp(d["updated"]).strftime("%-d. %-m. %Y")
                        if isinstance(d.get("updated"), (int, float)) else d.get("updated")),
        "stats": d.get("stats"),
        "top": [{"nazev": i.get("title"), "cena": i.get("price"), "zisk": round(i["profit"]),
                 "marze": round(100 * (i.get("margin") or 0)), "url": i.get("url"), "deal": i.get("deal")} for i in deals],
    }


def upozorneni():
    out = []
    for p in sorted(glob.glob(os.path.join(MINIE, "stav", "upozorneni-*.txt"))):
        try:
            with open(p, encoding="utf-8", errors="replace") as f:
                out.append(f.read(2000).strip())
        except OSError:
            pass
    return [u for u in out if u]


def spotreba():
    t = cti("stav/spotreba.json", 400_000)
    try:
        return json.loads(t) if t else None
    except ValueError:
        return None


def ukoly_vojta():
    """data/ukoly-vojta.md → [{skupina, text, kde, od, hotovo}]"""
    out, sk = [], ""
    for r in (cti("data/ukoly-vojta.md") or "").splitlines():
        if r.startswith("## "):
            sk = r[3:].strip()
            continue
        m = re.match(r"^- \[( |x)\] (.*)$", r)
        if m:
            vse = [c.strip() for c in m.group(2).split("|")]
            casti = [c for c in vse if not c.startswith(("odpovědi:", "odpověď:"))]
            out.append({"odpovedi": odpovedi_moznosti(sk, m.group(2)) if m.group(1) == " " else [],
                        "odpoved": next((c[len("odpověď:"):].strip() for c in vse if c.startswith("odpověď:")), ""),
                        "skupina": sk, "text": casti[0], "kde": casti[1] if len(casti) > 1 else "",
                        "od": casti[2] if len(casti) > 2 else "", "hotovo": m.group(1) == "x"})
    return out


ZAMEK = threading.Lock()


# ---------- Odpovědi tlačítky v Pro Vojtu (Vojta 21. 12. 2026: „Ano, bez peněz a účtů“) ----------
# Otázka je musí mít výslovně zapsané: „- [ ] text | kde | od | odpovědi: ano / ne“ a být v sekci 0.
# Druhá pojistka: text o penězích, účtech, přístupech, vydání nebo krocích správce tlačítka nedostane ani se značkou.
ODPOVEDI_ZAKAZ = re.compile(
    r"pen[íě]z|\bplat(it|b|eb|íš)|předplat|zaplat|\bkč\b|[$€]|\beur\b|\bcen[auyo]\b|koup|kupuj|nákup(y|u|ů|em)\b|nakup|objedn|"
    r"úč(et|t)|hesl|přihláš|přístup|oprávněn|klíč|token|schval|kód(u|y|em)? (pro|z)|sudo|správc|\broot|admin|/library/|hlídač|trezor|"
    r"vydán|vydat|publik|zveřejn|app store|google play|testflight|play console|reklam|admob|banner|smlouv|právn|licenc|faktur|daň|bank|pojišt",
    re.I)
ODPOVEDI_LOG = "data/odpovedi-domov.jsonl"


def odpovedi_moznosti(sekce, radek):
    """Možnosti tlačítek pro řádek úkolu, nebo [] (v nejistotě vždy [])."""
    if not re.match(r"0\.", sekce) or ODPOVEDI_ZAKAZ.search(radek):
        return []
    zn = [c.strip()[len("odpovědi:"):] for c in radek.split("|") if c.strip().startswith("odpovědi:")]
    if len(zn) != 1:
        return []
    m = [x.strip() for x in zn[0].split(" / ")]
    return m if 2 <= len(m) <= 4 and len(set(m)) == len(m) and all(0 < len(x) <= 60 for x in m) else []


def odpovez(d, test=False):
    """Zapíše odpověď z Domova k otázce v sekci 0 (řádek odškrtne, přidá odpověď, čas a původ), nebo ji vrátí zpět."""
    text, volba, zpet = str(d["text"]), str(d["odpoved"]), d.get("zpet") is True
    p = os.path.join(MINIE, "data/ukoly-vojta.md")
    ted = datetime.datetime.now()
    with ZAMEK:
        with open(p, encoding="utf-8") as f:
            radky = f.read().split("\n")
        sk = ""
        for i, r in enumerate(radky):
            if r.startswith("## "):
                sk = r[3:].strip()
            m = re.match(r"^- \[( |x)\] (.*)$", r)
            if not m or m.group(2).split("|")[0].strip() != text:
                continue
            if zpet:
                v = re.match(r"^- \[x\] (.*) \| odpověď: (.*) \(z Domova [^()|]*\)$", r)
                if not v or v.group(2) != volba:
                    continue
                radky[i] = "- [ ] " + v.group(1)
                break
            if m.group(1) != " ":
                continue
            if volba not in odpovedi_moznosti(sk, m.group(2)):
                return "tahle otázka tlačítka nemá"
            radky[i] = "- [x] %s | odpověď: %s (z Domova %d. %d. %d %d:%02d)" % (
                m.group(2), volba, ted.day, ted.month, ted.year, ted.hour, ted.minute)
            break
        else:
            return "otázka nenalezena"
        if test:
            return None
        # nejdřív stopa, pak změna: souhlas nesmí vzniknout bez záznamu
        with open(os.path.join(MINIE, ODPOVEDI_LOG), "a", encoding="utf-8") as f:
            f.write(json.dumps({"cas": ted.isoformat(timespec="seconds"), "zdroj": "Domov", "op": "zpet" if zpet else "odpoved",
                                "otazka": text, "odpoved": volba}, ensure_ascii=False) + "\n")
        with open(p + ".tmp", "w", encoding="utf-8") as f:
            f.write("\n".join(radky))
        os.replace(p + ".tmp", p)
    return None


# ---------- Rozhodnutí: karty s obrázkem a variantami (Vojta 26. 12. 2026) ----------
# Otázky píše hlavní Minie do data/karty/otazky.json, odpovědi se připisují do ODPOVEDI_LOG (řádky s "id").
# Platí poslední řádek karty; "zpet": true = odpověď vzata zpět, karta zase čeká. Kontrola karet: python3 server.py karty
# Ceny a nabídka v našich hrách smí být (Vojta o nich v kartách rozhoduje). Skutečné placení, účty, přihlášení,
# kroky správce a vydání ne: rozhoduje pole "druh" i text a text platí vždy, i když pole říká něco jiného.
KARTY = "data/karty/otazky.json"
KARTY_TEST = os.path.join(APP, "test-karty.json")
KARTY_OBRAZKY = os.path.join(MINIE, "data", "hlaseni")
KARTY_DRUHY = {"vzhled", "obsah", "cena-ve-hre", "jine"}  # bez pole = obyčejná karta; cokoli jiného se odmítne
KARTY_ZAKAZ = [
    ("skutečné placení", re.compile(r"\b(za|do|při|pře|u)?plať(me|te)?\b|plat(íme|íš|íte|ební|b[auyoě]|bou)\b|\b(koup|nakoup)(íme|íš|íte)\b|\bkup(me|te)?\b|"
                                     r"objedn|převod|převést|předplat|faktur|\bbank|pojišt|platební kart|investic|\bdaň|\bdaně", re.I)),
    ("účty a přihlášení", re.compile(r"\búč(et|tu|ty|tů|tem|tům|tech)\b|\bhesl[oaeu]|\bhesel\b|\bheslem\b|přihl[aá][sš]|oprávněn|přístupov|api klíč|\btoken(u|em)?\b", re.I)),
    ("kroky správce", re.compile(r"\bsudo\b|správc|\broot|\badmin|/library/|trezor|schvalovač", re.I)),
    ("vydání", re.compile(r"\bvyd(at|áme|áš|áte|ej|ejme|ejte)\b|vydání (appky|aplikace|hry|verze|do |na |v )|zveřejn|publik|"
                          r"\b(odesl|poslat|pošl|nahr|spust|pust)\w*.{0,40}(app store|google play|testflight|play console|apple|do obchod)", re.I)),
]
# „koupit“ a „zaplatit“ bez výslovného pole neprojde: může to být náš nákup, ne hráčův
KARTY_NAKUP = re.compile(r"\b(koupit|nakoupit|zaplatit|doplatit|platit)\b", re.I)
ID_KARTY = re.compile(r"^[A-Za-z0-9._-]{1,80}$")


def _karta(x):
    """Karta pro appku, nebo (None, důvod odmítnutí). V nejistotě se karta odmítne."""
    if not isinstance(x, dict):
        return None, "karta není objekt"
    if not isinstance(x.get("id"), str) or not ID_KARTY.match(x["id"]):
        return None, "neplatné id"
    t = {k: x.get(k) if x.get(k) is not None else "" for k in ("appka", "otazka", "proc", "relace", "od")}
    if not all(isinstance(v, str) and len(v) <= 600 for v in t.values()) or not t["otazka"].strip():
        return None, "chybí otázka nebo je některý text moc dlouhý"
    volby = x.get("volby")
    if not isinstance(volby, list) or not 2 <= len(volby) <= 6:
        return None, "variant musí být 2 až 6"
    ven = []
    for v in volby:
        if not isinstance(v, dict) or not isinstance(v.get("t"), str) or not 0 < len(v["t"].strip()) <= 120 or not isinstance(v.get("p") or "", str):
            return None, "neplatná varianta"
        ven.append({"t": v["t"].strip(), "p": (v.get("p") or "").strip()[:200], "d": bool(v.get("d"))})
    if len({v["t"] for v in ven}) != len(ven):
        return None, "dvě varianty mají stejný text"
    druh = x.get("druh")
    if druh is not None and druh not in KARTY_DRUHY:
        return None, "druh „%s“ do karet nepatří (smí být: %s)" % (druh, ", ".join(sorted(KARTY_DRUHY)))
    text = " \n ".join([t["appka"], t["otazka"], t["proc"]] + [v["t"] + " \n " + v["p"] for v in ven])
    for duvod, vzor in KARTY_ZAKAZ:
        m = vzor.search(text)
        if m:
            return None, "%s do karet nepatří („%s“)" % (duvod, m.group(0))
    m = KARTY_NAKUP.search(text)
    if m and druh != "cena-ve-hre":
        return None, "„%s“ smí být jen u karty s \"druh\": \"cena-ve-hre\"" % m.group(0)
    return {"id": x["id"], **{k: v.strip() for k, v in t.items()}, "volby": ven, "spech": bool(x.get("spech"))}, None


def karta_obrazek(rel):
    """Cesta k obrázku karty uvnitř data/hlaseni, jinak None."""
    if not isinstance(rel, str) or not rel or "\0" in rel:
        return None
    rel = rel[len("data/hlaseni/"):] if rel.startswith("data/hlaseni/") else rel
    p = bezpecna_cesta(KARTY_OBRAZKY, rel)
    return p if p and p.lower().endswith((".jpg", ".jpeg", ".png", ".webp")) and os.path.isfile(p) else None


def _karty_odpovedi():
    """{id: poslední řádek} z ODPOVEDI_LOG; starší odpovědi z Pro Vojtu id nemají a přeskočí se."""
    out = {}
    try:
        with open(os.path.join(MINIE, ODPOVEDI_LOG), encoding="utf-8") as f:
            for r in f:
                try:
                    x = json.loads(r)
                except ValueError:
                    continue
                if isinstance(x, dict) and isinstance(x.get("id"), str):
                    out[x["id"]] = x
    except OSError:
        pass
    return out


def karty_nacti(test=False):
    """{karty: [...], odmitnute: [{id, duvod}]}, nebo {chyba}. Soubor chybí = žádné karty."""
    p = KARTY_TEST if test else os.path.join(MINIE, KARTY)
    try:
        with open(p, encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, list):
            raise ValueError("má být pole")
    except FileNotFoundError:
        data = []
    except (OSError, ValueError) as e:
        return {"chyba": "karty nejdou přečíst: %s" % e, "karty": [], "odmitnute": []}
    odp, karty, odmitnute, videne = {} if test else _karty_odpovedi(), [], [], set()
    for x in data:
        k, duvod = _karta(x)
        if k and k["id"] in videne:
            k, duvod = None, "id už má jiná karta"
        if not k:
            odmitnute.append({"id": str(x.get("id"))[:80] if isinstance(x, dict) else "?", "duvod": duvod})
            continue
        videne.add(k["id"])
        k["obrazek"] = None
        if x.get("obrazek"):
            o = karta_obrazek(x["obrazek"])
            if o:
                rel = os.path.relpath(o, os.path.realpath(KARTY_OBRAZKY))
                k["obrazek"] = "/karty-obrazky/%s?v=%x%s" % (urllib.parse.quote(rel), os.stat(o).st_mtime_ns, "&test=1" if test else "")
            else:
                odmitnute.append({"id": k["id"], "duvod": "obrázek se nenašel v data/hlaseni, karta jde bez něj"})
        r = odp.get(k["id"])
        # odpověď platí jen k otázce, na kterou padla: přepsaná otázka nebo zrušená varianta čeká znovu
        plati = r and r.get("zpet") is not True and r.get("otazka") == k["otazka"] and (r.get("volba") is None or r["volba"] in [v["t"] for v in k["volby"]])
        k["odpoved"] = {"volba": r.get("volba"), "poznamka": r.get("poznamka") or "", "cas": r.get("cas")} if plati else None
        karty.append(k)
    return {"karty": karty, "odmitnute": odmitnute}


def karta_odpovez(d, test=False):
    """Připíše odpověď na kartu. Vrací (řádek, None), nebo (None, chyba). test=True vše ověří na zkušebních kartách a nic nezapíše."""
    if not isinstance(d, dict):
        return None, "neplatný požadavek"
    volba, pozn, zpet = d.get("volba"), d.get("poznamka") or "", d.get("zpet") is True
    if not isinstance(pozn, str) or len(pozn) > 2000:
        return None, "poznámka je moc dlouhá"
    pozn = pozn.strip()
    with ZAMEK:
        k = next((x for x in karty_nacti(test)["karty"] if x["id"] == d.get("id")), None)
        if not k:
            return None, "tahle karta už nečeká"
        if d.get("otazka") != k["otazka"]:
            return None, "otázka se mezitím změnila"
        if zpet:
            if not test and not k["odpoved"]:
                return None, "karta odpověď nemá"
            volba, pozn = None, ""
        elif volba is None and not pozn:
            return None, "chybí varianta i poznámka"
        elif volba is not None and volba not in [v["t"] for v in k["volby"]]:
            return None, "tahle varianta na kartě není"
        radek = {"id": k["id"], "volba": volba, "poznamka": pozn, "cas": datetime.datetime.now().isoformat(timespec="seconds"),
                 "relace": k["relace"], "zpet": zpet, "otazka": k["otazka"], "zdroj": "Domov"}
        if not test:
            with open(os.path.join(MINIE, ODPOVEDI_LOG), "a", encoding="utf-8") as f:
                f.write(json.dumps(radek, ensure_ascii=False) + "\n")
    return radek, None


def odskrtni(text, hotovo):
    """V data/ukoly-vojta.md přepne první úkol s daným textem na [x] / [ ]. Vrací True, když ho našel."""
    p = os.path.join(MINIE, "data/ukoly-vojta.md")
    with ZAMEK:
        with open(p, encoding="utf-8") as f:
            radky = f.read().split("\n")
        for i, r in enumerate(radky):
            m = re.match(r"^- \[( |x)\] (.*)$", r)
            if m and m.group(2).split("|")[0].strip() == text:
                zbytek = m.group(2)
                o = None if hotovo else re.search(r" \| odpověď: (.*) \(z Domova [^()|]*\)$", zbytek)
                if o:  # znovu otevřená otázka nesmí dál nést starou odpověď
                    zbytek = zbytek[:o.start()]
                    with open(os.path.join(MINIE, ODPOVEDI_LOG), "a", encoding="utf-8") as f:
                        f.write(json.dumps({"cas": datetime.datetime.now().isoformat(timespec="seconds"), "zdroj": "Domov", "op": "zpet",
                                            "otazka": text, "odpoved": o.group(1)}, ensure_ascii=False) + "\n")
                radky[i] = "- [%s] %s" % ("x" if hotovo else " ", zbytek)
                tmp = p + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    f.write("\n".join(radky))
                os.replace(tmp, p)
                return True
    return False


# ---------- Knižní nákupy: úložiště data/knihy.json ----------
# Jediné místo se stavem knih. Zapisuje sem appka (stavy, hlášení, ruční knihy) a noční skript (nové tipy),
# oba pod zámkem data/knihy.json.lock.
KNIHY_KOLEKCE = ("books", "feedback")


def knihy_nacti():
    try:
        with open(os.path.join(MINIE, "data/knihy.json"), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    for k in KNIHY_KOLEKCE + ("meta",):
        d.setdefault(k, {})
    return d


# Původní odhady (Vojta 28. 12.): estFirst při nálezu a estBuy při koupi se jednou zapíšou a dál nemění, změny estSale jdou do
# estHistory. Platí kopie v data/knihy-odhady.json; do knihy.json se podle ní vracejí i po zápisu skriptu přímo do souboru.
# Bez toho souboru se nedělá nic (zakládá ho skripty/knihy_odhady.py doplnit, ať se za původní nevydá dnešní odhad).
KNIHY_KOUPENE = ("koupeno", "na-ceste", "doma", "odeslano", "v-prodeji", "prodano")
KNIHY_ODHADY = ("estFirst", "estBuy", "estHistory")


def _json_zapis(p, d):
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(p + ".tmp", p)


def knihy_odhady(d, via):
    """Srovná odhady v načtených knihách d (volat pod zámkem). Vrací True, když se v knihách něco změnilo."""
    p = os.path.join(MINIE, "data/knihy-odhady.json")
    if not os.path.exists(p):
        return False
    with open(p, encoding="utf-8") as f:
        o = json.load(f)
    pred, zmena, ted = json.dumps(o, sort_keys=True), False, datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    for ident, b in d["books"].items():
        est, z = b.get("estSale"), o.get(ident)
        if z is None:
            z = o[ident] = {"est": None}
        if est != z.get("est"):
            if est is not None and z.get("est") is None and not z.get("estFirst"):
                z["estFirst"] = {"price": est, "at": b.get("createdAt") or ted}
            elif est is not None:
                z.setdefault("estHistory", []).append({"price": est, "at": ted, "via": via})
            z["est"] = est
        koupe = [h.get("at") for h in b.get("history") or [] if h.get("state") in KNIHY_KOUPENE]
        if koupe or b.get("state") in KNIHY_KOUPENE:
            if not z.get("koupeno"):
                z["koupeno"] = True
                if est is not None:
                    z["estBuy"] = {"price": est, "at": koupe[0] if koupe else ted}
        elif z.pop("koupeno", None):  # koupě vzatá zpět tlačítkem Vrátit: kniha koupená nebyla
            z.pop("estBuy", None)
        for k in KNIHY_ODHADY:
            if b.get(k) != z.get(k):
                zmena = True
                if k in z:
                    b[k] = z[k]
                else:
                    b.pop(k)
    if json.dumps(o, sort_keys=True) != pred:
        _json_zapis(p, o)
    return zmena


def hlidej_odhady(interval=5):
    """Skripty zapisují knihy přímo do souboru: po každé změně se odhady srovnají."""
    p, videno = os.path.join(MINIE, "data/knihy.json"), None
    while True:
        try:
            if os.stat(p).st_mtime_ns != videno:
                with ZAMEK, open(p + ".lock", "w") as zamek:
                    fcntl.flock(zamek, fcntl.LOCK_EX)
                    with open(p, encoding="utf-8") as f:
                        d = json.load(f)
                    if knihy_odhady(d, "skript"):
                        _json_zapis(p, d)
                    videno = os.stat(p).st_mtime_ns
        except Exception as e:  # rozepsaný nebo poškozený soubor: nesahat, zkusit znovu
            print(f"odhady knih: {e}", flush=True)
        threading.Event().wait(interval)


def knihy_zapis(cesta, op, data, pred=None):
    """op set = celý dokument, update = jen dané položky existujícího. Cesta kolekce/id.
    pred = položky, jak je stránka viděla před změnou; když se mezitím změnily, nic se nezapíše a vrátí se None."""
    m = re.match(r"^(books|feedback)/([A-Za-z0-9_-]{1,80})$", cesta)
    if not m or op not in ("set", "update") or not isinstance(data, dict):
        return False
    p = os.path.join(MINIE, "data/knihy.json")
    with ZAMEK, open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        # poškozený soubor nesmí jít přepsat prázdným
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                json.load(f)
        d = knihy_nacti()
        kol, ident = m.groups()
        knihy_odhady(d, "skript")  # co mezitím zapsaly skripty
        if op == "update":
            if ident not in d[kol]:
                return False
            if any(d[kol][ident].get(k) != v for k, v in (pred or {}).items()):
                return None
            d[kol][ident].update(data)
        else:
            d[kol][ident] = data
        knihy_odhady(d, "ručně")
        with open(p + ".tmp", "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
        os.replace(p + ".tmp", p)
    return True


def _kus_knihobotu(url):
    """Číslo kusu z odkazu (knihobot.cz/g/<titul>/b/<kus>), bez kusu jen titul. None = není to stránka knihy na Knihobotu."""
    m = re.match(r"^https://(?:www\.)?knihobot\.cz/g/(\d+)(?:/b/(\d+))?(?:[/?#]|$)", url)
    return None if not m else ("b" + m.group(2) if m.group(2) else "g" + m.group(1))


def knihy_navrh(d, test=False):
    """Návrh nižší ceny knihy v prodeji (28. 12.). Zapisuje ho kontrola cen, potvrzuje Vojta nebo Anička na kartě.
    S kind "sold" je to návrh „možná prodáno“ (náš kus z Knihobotu zmizel): bez ceny a jen s číslem kusu v odkazu.
    Mění jen priceProposal, cenu samotnou nikdy. Vrací (návrh, chyba); chyba je kód, podle kterého skript pozná, proč ne."""
    ident, cena, url = d.get("id"), d.get("price"), d.get("url")
    kus = _kus_knihobotu(url) if isinstance(url, str) and len(url) <= 300 else None
    prodano = d.get("kind") == "sold"
    if not isinstance(ident, str) or not kus or d.get("kind") not in (None, "sold"):
        return None, "neplatná data"
    if prodano and (cena is not None or not kus.startswith("b")):
        return None, "neplatná data"
    if not prodano and (isinstance(cena, bool) or not isinstance(cena, int) or not 0 < cena < 1_000_000):
        return None, "neplatná data"
    if any(d.get(k) is not None and (not isinstance(d[k], str) or len(d[k]) > 300) for k in ("edition", "reason", "seenAt")):
        return None, "neplatná data"
    videno = d.get("seenAt") or datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    try:
        datetime.datetime.fromisoformat(videno.replace("Z", "+00:00"))
    except ValueError:
        return None, "neplatná data"
    navrh = {**({"kind": "sold"} if prodano else {"price": cena}), "url": url, "edition": d.get("edition") or "", "seenAt": videno, "reason": d.get("reason") or ""}
    p = os.path.join(MINIE, "data/knihy.json")
    with ZAMEK, open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        with open(p, encoding="utf-8") as f:
            data = json.load(f)
        b = data.get("books", {}).get(ident)
        if b is None:
            return None, "kniha neexistuje"
        if b.get("state") != "v-prodeji":
            return None, "není v prodeji"
        if not prodano and b.get("listPrice") is not None and cena >= b["listPrice"]:
            return None, "není nižší"
        if any(z.get("kind") == d.get("kind") and z.get("price") == cena and _kus_knihobotu(z.get("url") or "") == kus for z in b.get("priceRejected") or []):
            return None, "zamítnuto"
        if not test:
            b["priceProposal"] = navrh
            with open(p + ".tmp", "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            os.replace(p + ".tmp", p)
    return navrh, None


def knihy_prehled():
    knihy = knihy_nacti()["books"]
    nove = [b for b in knihy.values() if b.get("state") == "nalezeno"]
    nove.sort(key=lambda b: b.get("profit") or 0, reverse=True)
    # Stejné vzorce jako stránka Knižní nákupy (projekty/knizni-nakupy/index.html): 80 % prodejní ceny − 29 Kč poplatek.
    def naklad(b):
        return (b.get("buyPrice") or b.get("askPrice") or 0) + (b.get("shipping") if b.get("shipping") is not None else 80) + (b.get("buyFee") or 0)
    def vyplata(b):
        if b.get("payout") is not None:
            return b["payout"]
        return 0.8 * b["salePrice"] - 29 if b.get("salePrice") else None
    def cena(b):  # skutečná cena v prodeji má přednost před odhadem
        return b.get("listPrice") or b.get("estSale")
    drzene = [b for b in knihy.values() if b.get("state") in ("koupeno", "na-ceste", "doma", "odeslano", "v-prodeji")]
    prodane = [b for b in knihy.values() if b.get("state") == "prodano"]
    penize = {"vydelano": round(sum(vyplata(b) - naklad(b) for b in prodane if vyplata(b) is not None)),
              "prodano": len(prodane), "v_obehu": len(drzene),
              "ocekavano": round(sum(0.8 * cena(b) - 29 - naklad(b) for b in drzene if cena(b)))}
    return {"celkem": len(knihy), "nalezeno": len(nove), "penize": penize,
            "top": [{k: b.get(k) for k in ("title", "source", "askPrice", "profit", "tier", "auction", "auctionEnd", "listingUrl")}
                    for b in nove[:6]]}


# ---------- Úlohy a rutiny: přehled a kontrola zdraví ----------
# Plánované úlohy Claude: snímek stav/ulohy.json (každou hodinu ho píše úloha prehled-uloh).
# Rutiny launchd: plisty cz.minie.* v ~/Library/LaunchAgents, jejich logy v ~/minie/logy a `launchctl list`.
# Stav: ok / pozor / chyba / vypnuto / ceka (zatím neběželo).

DNY = ["ne", "po", "út", "st", "čt", "pá", "so"]


def _pole(text, lo, hi):
    vals = set()
    for cast in text.split(","):
        krok = 1
        if "/" in cast:
            cast, k = cast.split("/", 1)
            krok = int(k)
        if cast == "*":
            a, b = lo, hi
        elif "-" in cast:
            a, b = (int(x) for x in cast.split("-", 1))
        else:
            a = b = int(cast)
        vals.update(range(a, b + 1, krok))
    return vals


def cron_rozbor(cron):
    try:
        m, h, dom, mon, dow = cron.split()
        d = _pole(dow, 0, 7)
        if 7 in d:
            d.add(0)
        return _pole(m, 0, 59), _pole(h, 0, 23), _pole(dom, 1, 31), _pole(mon, 1, 12), d, dom == "*", dow == "*"
    except (ValueError, AttributeError):
        return None


def cron_predchozi(cron, ted):
    """Poslední čas <= ted, kdy měl cron spustit (hledá 8 dní zpět)."""
    r = cron_rozbor(cron)
    if not r:
        return None
    M, H, DOM, MON, DOW, dom_vse, dow_vse = r
    t = ted.replace(second=0, microsecond=0)
    konec = t - datetime.timedelta(days=8)
    while t > konec:
        cdow = (t.weekday() + 1) % 7
        if dom_vse or dow_vse:
            den_ok = (t.day in DOM) and (cdow in DOW)
        else:
            den_ok = (t.day in DOM) or (cdow in DOW)
        if not (den_ok and t.month in MON):
            t = t.replace(hour=0, minute=0) - datetime.timedelta(minutes=1)
            continue
        if t.hour not in H:
            t = t.replace(minute=0) - datetime.timedelta(minutes=1)
            continue
        if t.minute in M:
            return t
        t -= datetime.timedelta(minutes=1)
    return None


def cron_cesky(cron):
    r = cron_rozbor(cron or "")
    if not r:
        return cron or "jednorázově"
    m, h, _, _, dow, _, dow_vse = r
    if len(h) == 24:
        return "každou hodinu v :%02d" % min(m) if len(m) == 1 else "několikrát za hodinu"
    cas = ", ".join("%d:%02d" % (hh, mm) for hh in sorted(h) for mm in sorted(m))
    d = sorted(dow - {7})
    if dow_vse or len(d) == 7:
        dny = "denně"
    elif d == [1, 2, 3, 4, 5]:
        dny = "po–pá"
    elif d == [0, 6]:
        dny = "so, ne"
    else:
        dny = ", ".join(DNY[x] for x in d)
    return "%s %s" % (dny, cas)


def _cas(s):
    if not s:
        return None
    try:
        t = datetime.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return t.astimezone() if t.tzinfo else t.astimezone()
    except ValueError:
        return None


def _iso(t):
    return t.astimezone().isoformat(timespec="minutes") if t else None


TOLERANCE = datetime.timedelta(minutes=40)  # úlohy Claude startují s posunem až několik minut


def ulohy_claude(ted):
    t = cti("stav/ulohy.json", 200_000)
    try:
        d = json.loads(t) if t else None
    except ValueError:
        d = None
    if not d:
        return {"cas": None, "stary": True, "ulohy": []}
    snimek = _cas(d.get("cas")) or ted
    out = []
    for u in d.get("ulohy", []):
        posledni = _cas(u.get("posledni"))
        ocekavano = cron_predchozi(u.get("cron") or "", snimek - TOLERANCE)
        stav, pozn = "ok", u.get("souhrn") or ""
        if not u.get("zapnuto", True):
            stav, pozn = "vypnuto", "Vypnutá."
        elif u.get("stav") == "failed":
            stav = "chyba"
        elif u.get("stav") == "running":
            stav, pozn = "ok", "Právě běží."
        elif ocekavano and (not posledni or posledni < ocekavano - datetime.timedelta(minutes=5)):
            stav = "pozor" if posledni else "ceka"
            pozn = "Neproběhla %s." % ocekavano.strftime("%-d. %-m. v %-H:%M") if posledni else "Zatím neběžela."
        elif not posledni:
            stav, pozn = "ceka", "Zatím neběžela."
        out.append({"id": u.get("id"), "nazev": u.get("nazev") or u.get("id"), "kdy": cron_cesky(u.get("cron")),
                    "posledni": _iso(posledni), "dalsi": _iso(_cas(u.get("dalsi"))), "stav": stav, "pozn": pozn[:160]})
    return {"cas": _iso(snimek), "stary": (ted - snimek) > datetime.timedelta(hours=4), "ulohy": out}


RUTINY_NAZVY = {
    "domov": "Appka Domov", "kanal": "Brána iMessage", "schvalovac": "Schvalovač rutin",
    "strazce": "Strážce (hlídá aplikace)", "souhrn": "Ranní souhrn (skript)", "ceny": "Pondělní ceny",
    "test-exportu": "Test exportu po startu", "homeassistant": "Home Assistant", "souteze": "Soutěže (skript)", "diagnostika": "Diagnostika",
    "pripominky": "Připomínky z Domova", "dejiny-web": "Web Dějin domu", "knihy-carkod": "Knihy: čtečka čárových kódů",
    "lego": "LEGO: hlídání cen", "zaloha": "Noční záloha", "zatez": "Zátěž Macu",
    "testflight": "Mirasky: noční build", "testflight-mapemo": "Mapemo: noční build",
}


def _launchctl():
    try:
        import subprocess
        v = subprocess.run(["/bin/launchctl", "list"], capture_output=True, text=True, timeout=5).stdout
    except Exception:
        return {}
    out = {}
    for r in v.splitlines()[1:]:
        c = r.split("\t")
        if len(c) == 3 and c[2].startswith("cz.minie."):
            out[c[2]] = {"pid": None if c[0] == "-" else c[0], "kod": c[1]}
    return out


def _plan_launchd(d):
    if d.get("KeepAlive"):
        return "stále běží", None, None
    if d.get("StartInterval"):
        n = int(d["StartInterval"])
        return ("každých %d min" % (n // 60) if n < 3600 else "každé %d h" % (n // 3600)), None, n
    sci = d.get("StartCalendarInterval")
    if sci:
        sci = sci if isinstance(sci, list) else [sci]
        casy = {}
        for x in sci:
            casy.setdefault("%d:%02d" % (x.get("Hour", 0), x.get("Minute", 0)), []).append(x.get("Weekday"))
        popis = []
        for cas, dny in casy.items():
            dny = sorted({7 if w is None else (0 if w == 7 else w) for w in dny})
            if 7 in dny:
                popis.append("denně " + cas)
            elif dny == [1, 2, 3, 4, 5]:
                popis.append("po–pá " + cas)
            elif dny == [0, 6]:
                popis.append("so, ne " + cas)
            else:
                popis.append(", ".join(DNY[w] for w in dny) + " " + cas)
        # cron pro výpočet předchozího spuštění
        crony = ["%d %d * * %s" % (x.get("Minute", 0), x.get("Hour", 0), "*" if x.get("Weekday") is None else x["Weekday"]) for x in sci]
        return "; ".join(popis), crony, None
    if d.get("RunAtLoad"):
        return "po startu Macu", None, None
    return "?", None, None


def rutiny_launchd(ted):
    import plistlib
    lc = _launchctl()
    out = []
    for p in sorted(glob.glob(os.path.expanduser("~/Library/LaunchAgents/cz.minie.*.plist"))):
        try:
            with open(p, "rb") as f:
                d = plistlib.load(f)
        except Exception:
            continue
        label = d.get("Label", os.path.basename(p)[:-6])
        jmeno = label.replace("cz.minie.", "")
        kdy, crony, interval = _plan_launchd(d)
        # Buildy píšou každý běh do vlastního souboru (testflight-20261229-0230.log): platí nejnovější z nich
        log = os.path.join(MINIE, "logy", jmeno + ".log")
        behy = glob.glob(os.path.join(MINIE, "logy", glob.escape(jmeno) + "-" + "[0-9]" * 8 + "-" + "[0-9]" * 4 + ".log"))
        if behy:
            log = max([log] * os.path.exists(log) + behy, key=os.path.getmtime)
        try:
            posledni = datetime.datetime.fromtimestamp(os.path.getmtime(log)).astimezone()
        except OSError:
            posledni = None
        try:
            with open(log, encoding="utf-8", errors="replace") as f:
                f.seek(max(0, os.path.getsize(log) - 4000))
                konec = f.read()
        except OSError:
            konec = ""
        kody = re.findall(r"\(kód (\d+)\)|^kód (\d+)$", konec, re.M)
        posl_kod = next((a or b for a, b in reversed(kody)), None) if kody else None
        info = lc.get(label)
        stav, pozn = "ok", ""
        if jmeno == "domov":
            pozn = "Tahle appka, právě odpovídá."
        elif d.get("KeepAlive") and info is not None and not info["pid"]:
            stav, pozn = "chyba", "Neběží (poslední kód %s)." % info["kod"]
        elif crony:
            ocek = max(filter(None, (cron_predchozi(c, ted - datetime.timedelta(minutes=10)) for c in crony)), default=None)
            nainst = datetime.datetime.fromtimestamp(os.path.getmtime(p)).astimezone()
            if ocek and ocek > nainst and (not posledni or posledni < ocek):
                stav, pozn = "pozor", "Neproběhla %s." % ocek.strftime("%-d. %-m. v %-H:%M")
            elif not posledni:
                stav, pozn = "ceka", "Zatím neběžela."
        elif interval:
            if not posledni or (ted - posledni).total_seconds() > interval * 2.5:
                stav, pozn = "pozor", "Dlouho se neozvala."
        if stav == "ok" and posl_kod not in (None, "0"):
            stav, pozn = "chyba", "Poslední běh skončil kódem %s." % posl_kod
        if stav == "ok" and info and info["kod"] not in ("0", "-") and not info["pid"] and not d.get("KeepAlive"):
            stav, pozn = "chyba", "Poslední běh skončil kódem %s." % info["kod"]
        if info and info["pid"] and not pozn:
            pozn = "Běží."
        out.append({"id": label, "nazev": RUTINY_NAZVY.get(jmeno, jmeno), "kdy": kdy, "posledni": _iso(posledni),
                    "stav": stav, "pozn": pozn})
    return {"launchctl": bool(lc), "rutiny": out}


def trezor():
    import urllib.request
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/version", timeout=2) as r:
            json.loads(r.read().decode())
        return {"nazev": "Trezor (lokální model)", "kdy": "stále běží", "stav": "ok", "pozn": "Odpovídá."}
    except Exception:
        return {"nazev": "Trezor (lokální model)", "kdy": "stále běží", "stav": "chyba", "pozn": "Neodpovídá. Citlivé dokumenty teď nikdo nezpracuje."}


def ulohy():
    ted = datetime.datetime.now().astimezone()
    c, l = ulohy_claude(ted), rutiny_launchd(ted)
    vse = c["ulohy"] + l["rutiny"] + [trezor()]
    problemy = sum(1 for x in vse if x["stav"] in ("chyba", "pozor")) + (1 if c["stary"] else 0)
    return {"claude": c, "launchd": l, "trezor": vse[-1], "problemy": problemy, "ted": _iso(ted)}


def souteze_stat():
    """Statistiky soutěží: zapisuje je relace Soutěže z trackeru (Google Sheets) do stav/souteze-statistiky.json."""
    t = cti("stav/souteze-statistiky.json", 300_000)
    try:
        return json.loads(t) if t else None
    except ValueError:
        return None


def majetek():
    """Soupis majetku (relace Majetek): souhrn data/prehled.json a položky z data/<kategorie>.json, jen ke čtení.
    Fotky ani identifikace se neposílají, appka ukazuje jen název, místo, počet a co je k ověření."""
    zaklad = os.path.join(MINIE, "projekty", "majetek", "data")
    try:
        with open(os.path.join(zaklad, "prehled.json"), encoding="utf-8") as f:
            p = json.load(f)
    except (OSError, ValueError):
        return None
    for k in p.get("kategorie", []):
        try:
            with open(os.path.join(zaklad, os.path.basename(str(k.get("kategorie"))) + ".json"), encoding="utf-8") as f:
                pol = json.load(f).get("polozky", [])
        except (OSError, ValueError, AttributeError):
            pol = []
        k["polozky"] = [{"nazev": x.get("nazev"), "misto": x.get("misto"), "pocet": x.get("pocet"),
                         "overit": bool(x.get("overit")), "poznamka": x.get("poznamka")} for x in pol]
    return p


def limity():
    """Zbytek limitů Claude (nepovinné pole pro Stav Minie). Čte stav/limity.json, které píše
    skripty/limity-statusline.sh. Bez souboru nebo se starými údaji vrátí None a appka řádek skryje."""
    try:
        with open(os.path.join(MINIE, "stav", "limity.json"), encoding="utf-8") as f:
            d = json.load(f)
        ted = datetime.datetime.now().timestamp()
        out = {"cas": datetime.datetime.fromtimestamp(float(d.get("cas") or 0)).isoformat(timespec="minutes")}
        pet, tyden = d.get("five_hour") or {}, d.get("seven_day") or {}
        if pet.get("used_percentage") is not None and float(pet.get("resets_at") or 0) > ted:
            out["pet_hodin_zbyva"] = max(0, round(100 - float(pet["used_percentage"])))
            out["pet_hodin_do"] = datetime.datetime.fromtimestamp(float(pet["resets_at"])).strftime("%-H:%M")
        if tyden.get("used_percentage") is not None and float(tyden.get("resets_at") or 0) > ted:
            out["tyden_zbyva"] = max(0, round(100 - float(tyden["used_percentage"])))
        return out if "pet_hodin_zbyva" in out else None
    except (OSError, ValueError, TypeError, AttributeError):
        return None


# ---------- Roadmapa (data/navrh-limity-roadmapa.md, bod 5; Vojta schválil 19. 12.) ----------
# Sbírá všechny plány oblastí (data/tovarna-plan.json, data/rodokmen-plan.json, data/plan-*.json včetně
# plan-pravidelne.json) a stav rozpočtu (stav/rozpocet.json z skripty/rozpocet.py stav). Jen čtení; měnit čas
# jde dál přes POST /api/plan. Stránka přijde po komponentách od Designu.
ROADMAPA_POLE = ("id", "faze", "obdobi", "nazev", "kdo", "stav", "kdy", "odhad_ai", "limit", "po", "skutecne_min",
                 "oblast", "pasmo", "opakovani", "pozn", "zmenil")


def roadmapa():
    import glob
    data = os.path.join(MINIE, "data")
    soubory = [os.path.join(data, "tovarna-plan.json"), os.path.join(data, "rodokmen-plan.json")]
    soubory += sorted(x for x in glob.glob(os.path.join(data, "plan-*.json")) if x not in soubory)
    plany = []
    for f in soubory:
        jmeno = os.path.basename(f)[:-5]
        oblast = {"tovarna-plan": "tovarna", "rodokmen-plan": "rodokmen"}.get(jmeno, jmeno[5:] if jmeno.startswith("plan-") else jmeno)
        try:
            if os.path.getsize(f) > 2_000_000:
                raise ValueError("velký")
            with open(f, encoding="utf-8") as h:
                d = json.load(h)
        except (OSError, ValueError):
            plany.append({"soubor": jmeno, "oblast": oblast, "chyba": True, "polozky": []})
            continue
        polozky = []
        for x in d.get("polozky", []) if isinstance(d, dict) else []:
            if isinstance(x, dict) and x.get("id"):
                y = {k: x[k] for k in ROADMAPA_POLE if k in x}
                y.setdefault("oblast", oblast)
                polozky.append(y)
        plany.append({"soubor": jmeno, "oblast": oblast, "aktualizace": d.get("aktualizace"), "polozky": polozky})
    rozpocet = _json_soubor("stav/rozpocet.json", 500_000) or None
    return {"ted": datetime.datetime.now().isoformat(timespec="minutes"), "plany": plany, "rozpocet": rozpocet}


def rozpocet_kratce():
    """Výtah ze stav/rozpocet.json (skripty/rozpocet.py stav) pro Přehled: limity, pásma, spotřeba po oblastech.
    Celý výstup je v /api/roadmapa. Starší než 6 h nebo chybějící = None."""
    d = _json_soubor("stav/rozpocet.json", 500_000)
    try:
        if not d or datetime.datetime.now().timestamp() - float(d.get("cas") or 0) > 6 * 3600:
            return None
    except (TypeError, ValueError):
        return None
    out = {k: d[k] for k in ("cas", "limity", "pasma", "spotreba", "spotreba_domacnost") if k in d}
    for k in ("tempo", "rezerva", "smi_projekty", "stav"):  # pole, která brána možná přidá
        if k in d:
            out[k] = d[k]
    return out


def rohlik():
    """Rohlík pro Domov (rozbor Výzkumu 19. 12., bod 4): stav/rohlik-domov.json píše relace Rohlík (skripty/rohlik_domov.py).
    Jen bezpečná pole, bez cen a adresy. Starší než 4 dny nebo neplatný = None, appka řádek skryje."""
    try:
        with open(os.path.join(MINIE, "stav", "rohlik-domov.json"), encoding="utf-8") as f:
            d = json.load(f)
        cas = _cas(d.get("cas"))
        if not cas or datetime.datetime.now(cas.tzinfo) - cas > datetime.timedelta(days=4):
            return None
        stav = d.get("stav") if d.get("stav") in ("kosik", "objednano", "doruceno", "nic") else None
        if not stav:
            return None
        return {"cas": _iso(cas), "stav": stav, "od": _iso(_cas(d.get("doruceni_od"))), "do": _iso(_cas(d.get("doruceni_do"))),
                "polozek": int(d.get("polozek") or 0), "pozn": str(d.get("pozn") or "")[:200]}
    except (OSError, ValueError, TypeError, AttributeError):
        return None


def kalendar_tyden():
    """Featura 4: akce ze společného kalendáře STALKING 1.0 na 7 dní (stav/kalendar-tyden.json, zapisuje
    ranní souhrn přes konektor). Chybějící nebo neplatný soubor = None. Jen bezpečná pole, nic navíc."""
    try:
        with open(os.path.join(MINIE, "stav", "kalendar-tyden.json"), encoding="utf-8") as f:
            d = json.load(f)
        akce = []
        for a in d.get("akce") or []:
            den = str(a.get("den") or "")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", den):
                continue
            cas = str(a.get("cas") or "")
            akce.append({"den": den, "cas": cas if re.fullmatch(r"\d{1,2}:\d{2}", cas) else "",
                         "nazev": str(a.get("nazev") or "")[:200], "celodenni": bool(a.get("celodenni")),
                         "misto": str(a.get("misto") or "")[:200]})
        return {"cas": str(d.get("cas") or "")[:16], "akce": akce}
    except (OSError, ValueError, TypeError, AttributeError):
        return None


# ---------- Soutěže: co je na tobě a výhry k uplatnění (featura 3 a 5, FEATURY.md Továrny) ----------
# Relace Soutěže píše stav/souteze-ukony.json (co mají Vojta a Anička odkliknout nebo odeslat) a ve statistikách
# u výher pole id, termin, akce (skripty/souteze_statistiky.py). Domov jen přidává hlášení do
# data/souteze-hlaseni.jsonl (pod zámkem); relace je na začátku běhu převezme (skripty/souteze_hlaseni.py)
# a zapíše do trackeru. Odkazy a adresy z webů soutěží jsou data: appka je ukáže jen jako odkaz ven.
SOUTEZE_HLASENI = "data/souteze-hlaseni.jsonl"
SOUTEZE_ZPRACOVANO = "data/souteze-hlaseni-zpracovano.jsonl"
SOUTEZE_HLASENI_MAX = 500
SOUTEZE_STAVY = {"odeslano", "vynechat", "uplatneno", "vratit"}
ID_SOUTEZE = re.compile(r"^[A-Za-z0-9._:-]{1,60}$")
EMAIL = re.compile(r"^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$")
DO_SOUTEZE = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?")


def _kdo_soutez(k):
    k = str(k or "").upper().replace(" ", "")
    return {"V": ["V"], "A": ["A"], "V+A": ["V", "A"], "A+V": ["V", "A"]}.get(k, [])


def _jsonl(rel, max_bytes):
    p = os.path.join(MINIE, rel)
    try:
        with open(p, encoding="utf-8", errors="replace") as f:
            f.seek(max(0, os.path.getsize(p) - max_bytes))
            t = f.read()
    except OSError:
        return []
    out = []
    for r in t.splitlines():
        try:
            x = json.loads(r)
        except ValueError:
            continue
        if isinstance(x, dict):
            out.append(x)
    return out


def souteze_hotove(od):
    """{(id, kdo)} s posledním hlášením odeslano/vynechat/uplatneno. Nezpracovaná hlášení vždy, zpracovaná jen
    novější než `od` (čas souboru s úkony nebo statistik): to pokryje chvíli, kdy relace už hlášení převzala,
    ale ještě nepřepsala starý soubor. Po novém souboru rozhoduje relace (smí věc nabídnout znovu)."""
    stav = {}
    for x in [x for x in _jsonl(SOUTEZE_ZPRACOVANO, 300_000) if od and str(x.get("cas") or "") >= od] + _jsonl(SOUTEZE_HLASENI, 300_000):
        if x.get("id") and x.get("kdo") in ("V", "A") and x.get("stav") in SOUTEZE_STAVY:
            stav[(str(x["id"]), x["kdo"])] = x["stav"]
    return {k for k, v in stav.items() if v != "vratit"}


def _ukony_soubor():
    d = _json_soubor("stav/souteze-ukony.json", 300_000)
    return d if isinstance(d.get("ukony"), list) else None


def _ukon(x):
    """Jeden úkon z relace, jen známá pole a jen bezpečné hodnoty. Neplatný = None."""
    if not isinstance(x, dict):
        return None
    ident, typ, kdo = str(x.get("id") or ""), x.get("typ"), _kdo_soutez(x.get("kdo"))
    if not ID_SOUTEZE.match(ident) or typ not in ("email", "chrome", "odkaz") or not kdo:
        return None
    nazev = re.sub(r"\s+", " ", str(x.get("nazev") or "")).strip()[:200]
    m = DO_SOUTEZE.match(str(x.get("do") or ""))
    if not nazev or not m:
        return None
    u = {"id": ident, "kdo": kdo, "typ": typ, "nazev": nazev, "co": re.sub(r"\s+", " ", str(x.get("co") or "")).strip()[:300],
         "do": m.group(1) + "T" + (m.group(2) or "23:59")}
    if typ == "email":
        komu = str(x.get("komu") or "").strip()
        if not EMAIL.match(komu):
            return None
        u.update(komu=komu, predmet=str(x.get("predmet") or "").replace("\n", " ").strip()[:200],
                 odpoved=str(x.get("odpoved") or "").strip()[:2000])
    if typ == "odkaz":
        odkaz = str(x.get("odkaz") or "").strip()
        if not re.match(r"^https?://[^\s<>\"]{1,1000}$", odkaz):
            return None
        u["odkaz"] = odkaz
    return u


def souteze_ukony():
    """Featura 3: stav/souteze-ukony.json bez položek po termínu a bez nahlášených (kdo se zúží na ty, na kom věc
    ještě je). Chybějící nebo neplatný soubor = None (appka blok Na vás neukáže)."""
    d = _ukony_soubor()
    if d is None:
        return None
    cas = str(d.get("cas") or "")[:16]
    hotove, ted = souteze_hotove(cas), datetime.datetime.now().isoformat(timespec="minutes")
    out = []
    for x in d["ukony"]:
        u = _ukon(x)
        if not u or u["do"] < ted:
            continue
        u["kdo"] = [k for k in u["kdo"] if (u["id"], k) not in hotove]
        if u["kdo"]:
            out.append(u)
    return {"cas": cas, "ukony": out}


def souteze_uplatnene():
    """Featura 5: id výher, které někdo v Domově označil Uplatněno a relace je ještě nepřepsala ve statistikách."""
    s = souteze_stat()
    if not isinstance(s, dict):
        return []
    vyhry = {v.get("id") for v in s.get("vyhry") or [] if isinstance(v, dict) and v.get("id")}
    return sorted({i for i, _ in souteze_hotove(str(s.get("cas") or "")[:16]) if i in vyhry})


def soutez_hlaseni(d, test=False):
    """Ověří hlášení z appky a přidá řádek do data/souteze-hlaseni.jsonl. Vrací (řádek, None), nebo (None, chyba).
    id musí být v aktuálních úkonech (s daným kdo), u Uplatněno mezi výhrami s termínem."""
    if not isinstance(d, dict):
        return None, "neplatný požadavek"
    ident, kdo, stav = d.get("id"), d.get("kdo"), d.get("stav")
    if stav not in SOUTEZE_STAVY:
        return None, "neznámý stav"
    if kdo not in ("V", "A"):
        return None, "neplatné kdo"
    if not isinstance(ident, str) or not ID_SOUTEZE.match(ident):
        return None, "neplatné id"
    nazev, druh = None, None
    if stav in ("odeslano", "vynechat", "vratit"):
        for x in (_ukony_soubor() or {}).get("ukony") or []:
            u = _ukon(x)
            if u and u["id"] == ident and kdo in u["kdo"]:
                nazev, druh = u["nazev"], "ukon"
    if nazev is None and stav in ("uplatneno", "vratit"):
        s = souteze_stat()
        for v in (s.get("vyhry") if isinstance(s, dict) else None) or []:
            if isinstance(v, dict) and v.get("id") == ident and v.get("akce") and v.get("kdo") == kdo:
                nazev, druh = str(v.get("nazev") or "")[:200], "vyhra"
    if nazev is None:
        return None, "taková položka v Soutěžích není"
    radek = {"id": ident, "kdo": kdo, "stav": stav, "cas": datetime.datetime.now().isoformat(timespec="seconds"),
             "nazev": nazev, "druh": druh}
    if test:
        return radek, None
    p = os.path.join(MINIE, SOUTEZE_HLASENI)
    with ZAMEK, open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        if len(_jsonl(SOUTEZE_HLASENI, 1_000_000)) >= SOUTEZE_HLASENI_MAX:
            return None, "hlášení je moc, relace Soutěže je asi nepřebírá"
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps(radek, ensure_ascii=False) + "\n")
    return radek, None


def prehled():
    return {
        "ukoly_vojta": ukoly_vojta(),
        "karty": karty_nacti(),  # Rozhodnutí (Vojta 26. 12.)
        "ulohy": ulohy(),
        "spotreba": spotreba(),
        "ted": datetime.datetime.now().isoformat(timespec="minutes"),
        "pocasi": (cti("stav/pocasi-dnes.txt") or "").strip() or None,
        "kalendar": [r[2:] for r in (cti("stav/kalendar-dnes.txt") or "").splitlines() if r.startswith("- ")],
        "pripominky": pripominky(),
        "souteze": cti("stav/souteze-dnes.md"),
        "souteze_cas": zmeneno("stav/souteze-dnes.md"),
        "souteze_stat": souteze_stat(),
        "majetek": majetek(),
        "tv": tv(),
        "soundbary": None if cti("data/ceny/soundbary.md") is None else True,
        "lego": lego(),
        "knihy": knihy_prehled(),
        "upozorneni": upozorneni(),
        "export_cas": (cti("stav/export-domaci.cas") or "").strip() or None,
        "projekty": [{"slozka": k, "nazev": v, "pocet": pocet_projektu(k)} for k, v in PROJEKTY.items()
                     if os.path.isfile(os.path.join(koren_projektu(k), "index.html"))],
        "rozpocet": rozpocet_kratce(),  # nepovinné; tempo a rezerva týdne pro stavový řádek na Přehledu
        "rohlik": rohlik(),  # nepovinné; None = karta Rohlíku se skryje
        "limity": limity(),  # nepovinné (nový Domov A); None = řádek limitů se skryje
        # Featura 1 (nepovinné): čas exportu Připomínek, fronta zápisu a jestli appka smí odškrtávat.
        # Bez nainstalované rutiny a bez úspěšného ověření id (rutina při 1. běhu) appka ukazuje Připomínky jen ke čtení jako dřív.
        "pripominky_cas": zmeneno("stav/pripominky.txt"),
        "pripominky_fronta": pripominky_fronta(),
        "pripominky_zapis": pripominky_zapis_zapnuty(),
        "pripominky_opakovane_ok": opakovane_povoleno(),
        "pripominky_pridat": pripominky_pridat_zapnuty(),
        "pripominky_odlozit": pripominky_odlozit_zapnuty(),  # Smaragd 2.4 (D33): Odložit, až to rutina umí  # featura 2: pole Přidat na nákup, až to rutina umí
        "kalendar_tyden": kalendar_tyden(),  # featura 4 (nepovinné): STALKING 1.0 na 7 dní, None = bez souboru
        # Featura 3 a 5 (nepovinné): co je na kom v Soutěžích (None = bez souboru) a výhry nahlášené jako uplatněné
        "souteze_ukony": souteze_ukony(),
        "souteze_uplatnene": souteze_uplatnene(),
    }


def pocet_projektu(k):
    if k not in POCTY:
        return None
    try:
        # zástupné osoby bez jména („Neurčené dítě“) se nepočítají
        return sum(1 for x in os.scandir(os.path.join(koren_projektu(k), POCTY[k])) if x.is_dir() and not x.name.startswith("neurcen"))
    except OSError:
        return None


# ---------- Týmy a agenti: diagram továren (Vojta 18. 12.) ----------
# Popis týmů je v ~/minie/data/tymy.json, agenty čteme přímo z <cesta>/.claude/agents/*.md,
# takže nová role se v diagramu objeví sama. Posílá se jen jméno, model a krátká věta, ne celý návod agenta.
def _frontmatter(cesta):
    try:
        with open(cesta, encoding="utf-8") as f:
            t = f.read(8000)
    except OSError:
        return {}
    if not t.startswith("---"):
        return {}
    out = {}
    for r in t[3:].split("\n---", 1)[0].splitlines():
        if ":" in r and not r.startswith(" "):
            k, v = r.split(":", 1)
            out[k.strip()] = v.strip().strip('"')
    return out


def _model(m):
    m = (m or "").lower()
    return next((x for x in ("opus", "sonnet", "haiku", "fable") if x in m), "jako relace")


def _kratce(popis):
    # Záložní věta pro agenta, kterého tymy.json ještě nezná: „Použij …: <co dělá>“, jinak první delší věta
    # po úvodu („Designér továrny.“), jinak věta s „Použij“.
    v = [x.strip() for x in re.split(r"(?<=[.!?])\s", popis) if x.strip()]
    v = [x for x in v if not re.match(r"^[^ ]+( [^ ]+)?( \(.*\))? (továrny|Výzkumu|Domova)\.$", x)]
    for x in v:
        if x.startswith("Použij") and ":" in x:
            t = x.split(":", 1)[1].strip()
            return (t[:1].upper() + t[1:])[:200]
    for x in v:
        if not x.startswith("Použij") and len(x) >= 25:
            return (x.split(":", 1)[0] + "." if ":" in x and len(x.split(":", 1)[0]) >= 25 else x)[:200]
    return (v[0] if v else popis)[:200]


def _nadpis(cesta, pryc=""):
    try:
        with open(cesta, encoding="utf-8") as f:
            for r in f:
                if r.startswith("# "):
                    return r[2:].strip().replace(pryc, "", 1).strip()
    except OSError:
        pass
    return None


def _rozdelano(typ, koren):
    if typ == "zakazky":
        z = os.path.join(koren, "zakazky")
        try:
            slozky = sorted(x.name for x in os.scandir(z) if x.is_dir() and not x.name.startswith("."))
        except OSError:
            return []
        return [_nadpis(os.path.join(z, s, "ZADANI.md"), "Zadání:") or s for s in slozky]
    if typ == "produkty":
        z = os.path.join(koren, "produkty")
        try:
            slozky = sorted(x.name for x in os.scandir(z) if x.is_dir() and not x.name.startswith("."))
        except OSError:
            return []
        return [_nadpis(os.path.join(z, s, "BRIEF.md")) or s for s in slozky]
    if typ == "trychtyr":
        out = []
        try:
            with open(os.path.join(koren, "TRYCHTYR.md"), encoding="utf-8") as f:
                for r in f:
                    m = re.match(r"^\| *(\w+) *\| *\[([^\]]+)\]", r)
                    if m and m.group(1) != "Stav":
                        out.append("%s · %s" % (m.group(2), m.group(1)))
        except OSError:
            pass
        return out
    return []


def tymy():
    try:
        with open(os.path.join(MINIE, "data", "tymy.json"), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        return None
    for t in d.get("tymy", []):
        koren = os.path.expanduser(t.get("cesta", ""))
        vety = t.get("agenti") or {}
        agenti = []
        try:
            soubory = sorted(x.name for x in os.scandir(os.path.join(koren, ".claude", "agents")) if x.name.endswith(".md"))
        except OSError:
            soubory = []
        for s in soubory:
            fm = _frontmatter(os.path.join(koren, ".claude", "agents", s))
            klic = s[:-3]
            v = vety.get(klic) or {}
            if isinstance(v, str):
                v = {"co": v}
            jmeno = v.get("role") or (fm.get("name") or klic).replace("-", " ").capitalize()
            agenti.append({"id": klic, "jmeno": jmeno, "model": _model(fm.get("model")),
                           "co": v.get("co") or _kratce(fm.get("description", "")), "nove": klic not in vety})
        poradi = list(vety)  # pořadí podle tymy.json (jak jdou ve fázích), noví agenti na konec
        agenti.sort(key=lambda a: poradi.index(a["id"]) if a["id"] in poradi else len(poradi))
        t["agenti"] = agenti
        t["prace"] = _rozdelano(t.get("automaticky"), koren)
        t.pop("cesta", None)
    d.pop("_popis", None)
    u = ulohy()
    d["rutiny"] = {"claude": [x["nazev"] for x in u["claude"]["ulohy"]] if u else [],
                   "mac": [x["nazev"] for x in u["launchd"]["rutiny"]] if u else []}
    return d


# ---------- Plán Továrny (Vojta 19. 12.): kdy co Továrna udělá ----------
# ~/minie/data/tovarna-plan.json vede Továrna; spouštěč v její relaci ho čte každých 10 minut.
# Appka mění jen čas „kdy“ u položek ve stavu plan nebo ceka a zapíše zmenil = "Vojta". Zámek tovarna-plan.json.lock.
PLAN = os.path.join(MINIE, "data", "tovarna-plan.json")
# Další plány stejného tvaru (Vojta 19. 12.): rodokmen + Dějiny domu, vede relace rodokmenu, čtou ho směny.
PLANY = {"tovarna": PLAN, "rodokmen": os.path.join(MINIE, "data", "rodokmen-plan.json")}


def plan_soubor(dotaz):
    """?plan=rodokmen → soubor; bez parametru Továrna. Další oblasti z data/plan-<oblast>.json (Plány, Vojta 19. 12.:
    „jeden projekt kde budou plány a master plán“); plan-pravidelne.json je jen ke čtení. Neznámý název → None."""
    n = urllib.parse.parse_qs(dotaz).get("plan", ["tovarna"])[0]
    if n in PLANY:
        return PLANY[n]
    if re.fullmatch(r"[a-z0-9-]{1,30}", n or "") and n != "pravidelne":
        f = os.path.join(MINIE, "data", "plan-%s.json" % n)
        return f if os.path.isfile(f) else None
    return None


def plan_nacti(soubor=PLAN):
    try:
        with open(soubor, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def plan_kdy(d, test, PLAN=PLAN):
    """Vrátí (položka, chyba). kdy = "RRRR-MM-DDTHH:MM" místního času, nebo null (podle pořadí)."""
    if not isinstance(d, dict) or not isinstance(d.get("id"), str) or ("kdy" not in d and d.get("ted") is not True):
        return None, "chybí id nebo kdy"
    # „Teď“ posílá {id, ted: true} a čas dá server. Jinak čas v minulosti odmítneme: výběr data na iOS
    # může cestou poslat mezihodnotu a Továrna by úkol spustila do 10 minut (Minie 19. 12., rozbor Výzkumu).
    kdy = datetime.datetime.now().strftime("%Y-%m-%dT%H:%M") if d.get("ted") is True else d.get("kdy")
    if kdy is not None:
        if not isinstance(kdy, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", kdy):
            return None, "čas není ve tvaru RRRR-MM-DDTHH:MM"
        try:
            t = datetime.datetime.strptime(kdy, "%Y-%m-%dT%H:%M")
        except ValueError:
            return None, "neplatné datum"
        ted = datetime.datetime.now()
        if t > ted + datetime.timedelta(days=366):
            return None, "nejvýš rok dopředu"
        if d.get("ted") is not True and t < ted.replace(second=0, microsecond=0) - datetime.timedelta(minutes=1):
            return None, "čas už minul, vyber pozdější nebo Teď"
    with ZAMEK, open(PLAN + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        with open(PLAN, encoding="utf-8") as f:
            plan = json.load(f)  # poškozený soubor nepřepíšeme
        pol = next((x for x in plan.get("polozky", []) if x.get("id") == d["id"]), None)
        if not pol:
            return None, "položka neexistuje"
        if pol.get("stav") not in ("plan", "ceka"):
            return None, "běžící nebo hotovou položku nejde přeplánovat"
        if test:
            return dict(pol, kdy=kdy, zmenil="Vojta"), None
        pol["kdy"], pol["zmenil"] = kdy, "Vojta"
        tmp = PLAN + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(plan, f, ensure_ascii=False, indent=1)
            f.write("\n")
        os.replace(tmp, PLAN)
        return pol, None


# Komprese textových souborů (Továrna, 20. 12.: rychlejší start Mirasky). .jpg/.png/.woff2 už komprimované jsou.
GZIP_PRIPONY = (".js", ".mjs", ".json", ".css", ".svg", ".html", ".bin", ".txt", ".md", ".webmanifest", ".xml", ".csv")
_GZIP_CACHE = {}  # cesta -> (mtime_ns, velikost, zabalená data)


def zabalit(p, st, data):
    """Gzip s pamětí podle času změny, aby se velké soubory nebalily při každém požadavku."""
    c = _GZIP_CACHE.get(p)
    if c and c[0] == st.st_mtime_ns and c[1] == st.st_size:
        return c[2]
    z = gzip.compress(data, compresslevel=6, mtime=0)
    if len(_GZIP_CACHE) > 400:
        _GZIP_CACHE.clear()
    _GZIP_CACHE[p] = (st.st_mtime_ns, st.st_size, z)
    return z


# ---------- Režim připomínek (Vojta 31. 12.): poznámky k prvkům appky pro Minii ----------
DOMOV_PRIPOMINKY = "data/domov-pripominky.jsonl"
DOMOV_PRIPOMINKY_MAX = 2000
DOMOV_PRIPOMINKY_STAVY = ("prijato", "pracuje", "hotovo", "zamitnuto")
ID_PRIPOMINKY = re.compile(r"^[a-z0-9-]{8,40}$")


def _domov_pripominka(x):
    """Ověří jednu připomínku a vrátí čistý řádek, nebo None. Neznámá pole zahodí."""
    def t(v, n):
        return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", v).strip()[:n] if isinstance(v, str) else ""
    def c(d, *klice):
        d = d if isinstance(d, dict) else {}
        return {k: max(-10**6, min(10**6, d[k])) if type(d.get(k)) in (int, float) and d[k] == d[k] else None for k in klice}
    if not isinstance(x, dict) or not isinstance(x.get("id"), str) or not ID_PRIPOMINKY.match(x["id"]):
        return None
    poznamka, stranka = t(x.get("poznamka"), 2000), t(x.get("stranka"), 200)
    if not poznamka or not stranka.startswith("#"):
        return None
    p = x.get("prvek") if isinstance(x.get("prvek"), dict) else {}
    okno = x.get("okno") if isinstance(x.get("okno"), dict) else {}
    return {"id": x["id"], "cas": datetime.datetime.now().isoformat(timespec="seconds"), "stav": "prijato",
            "poznamka": poznamka, "stranka": stranka, "nazev": t(x.get("nazev"), 100), "ramec": t(x.get("ramec"), 300) or None,
            "druh": "oblast" if x.get("druh") == "oblast" else "prvek",
            "prvek": {"selektor": t(p.get("selektor"), 600), "znacka": t(p.get("znacka"), 40), "text": t(p.get("text"), 200), "blok": t(p.get("blok"), 100)},
            "poloha": c(x.get("poloha"), "x", "y", "sirka", "vyska", "rolovani"),
            "okno": {**c(okno, "sirka", "vyska", "meritko"), "tmavy": okno.get("tmavy") is True},
            "vytvoreno": t(x.get("vytvoreno"), 19)}


def domov_pripominky_zapis(d, test=False):
    """Přidá připomínky do data/domov-pripominky.jsonl. Vrací (uložená id, None), nebo (None, chyba).
    Zapíše všechny, nebo žádnou. Id, které v souboru už je (opakované odeslání), se nezapíše znovu, ale potvrdí se."""
    davka = d.get("pripominky") if isinstance(d, dict) else None
    if not isinstance(davka, list) or not 1 <= len(davka) <= 20:
        return None, "neplatný požadavek"
    radky = [_domov_pripominka(x) for x in davka]
    if None in radky:
        return None, "neplatná připomínka"
    if test:
        return [r["id"] for r in radky], None
    p = os.path.join(MINIE, DOMOV_PRIPOMINKY)
    try:
        with ZAMEK, open(p + ".lock", "w") as zamek:
            fcntl.flock(zamek, fcntl.LOCK_EX)
            zname = {x.get("id") for x in _jsonl(DOMOV_PRIPOMINKY, 20_000_000)}
            nove = [r for r in {r["id"]: r for r in radky}.values() if r["id"] not in zname]
            if len(zname) + len(nove) > DOMOV_PRIPOMINKY_MAX:
                return None, "připomínek je moc, řekni to Minii"
            if nove:
                with open(p, "a", encoding="utf-8") as f:
                    f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in nove))
                    f.flush()
                    os.fsync(f.fileno())
    except OSError:
        return None, "soubor nejde zapsat"
    return [r["id"] for r in radky], None


def domov_pripominky_stav(ident, stav):
    """Změna stavu: další řádek {"id", "cas", "stav"}, platí poslední. Volá Minie: server.py pripominka <id> <stav>."""
    if stav not in DOMOV_PRIPOMINKY_STAVY:
        return "stav je jeden z: " + ", ".join(DOMOV_PRIPOMINKY_STAVY)
    p = os.path.join(MINIE, DOMOV_PRIPOMINKY)
    with open(p + ".lock", "w") as zamek:
        fcntl.flock(zamek, fcntl.LOCK_EX)
        if not any(x.get("id") == ident and x.get("poznamka") for x in _jsonl(DOMOV_PRIPOMINKY, 20_000_000)):
            return "taková připomínka není"
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps({"id": ident, "cas": datetime.datetime.now().isoformat(timespec="seconds"), "stav": stav}, ensure_ascii=False) + "\n")
    return None


def domov_pripominky_seznam(nejvys=20):
    """Odeslané pro panel v appce: posledních 20, nejnovější nahoře, s posledním stavem."""
    v = {}
    for x in _jsonl(DOMOV_PRIPOMINKY, 20_000_000):
        i = x.get("id")
        if x.get("poznamka"):
            v.setdefault(i, {"id": i, "cas": x.get("cas"), "poznamka": x["poznamka"], "nazev": x.get("nazev"), "stav": x.get("stav")})
        elif i in v and x.get("stav") in DOMOV_PRIPOMINKY_STAVY:
            v[i]["stav"] = x["stav"]
    return list(v.values())[-nejvys:][::-1]


def bezpecna_cesta(koren, rel):
    """Cesta uvnitř kořene, jinak None (žádné ../ ani odkazy ven)."""
    koren = os.path.realpath(koren)
    p = os.path.realpath(os.path.join(koren, rel))
    return p if p == koren or p.startswith(koren + os.sep) else None


class Obsluha(http.server.SimpleHTTPRequestHandler):
    server_version = "Domov/0.2"
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"}

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (datetime.datetime.now().strftime("%F %T"), fmt % args))

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", getattr(self, "_cache", "no-store"))
        super().end_headers()

    def json(self, data, kod=200):
        b = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        cesta = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if cesta == "/api/prehled":
            return self.json(prehled())
        if cesta == "/api/plan":
            soubor = plan_soubor(urllib.parse.urlsplit(self.path).query)
            return self.json(plan_nacti(soubor)) if soubor else self.send_error(404)
        if cesta == "/api/tymy":
            return self.json(tymy())
        if cesta == "/api/roadmapa":
            return self.json(roadmapa())
        if cesta == "/api/knihy":
            return self.json(knihy_nacti())
        dotaz = urllib.parse.urlsplit(self.path).query.split("&")
        if cesta == "/api/domov-pripominky":
            return self.json({"pripominky": [] if "test=1" in dotaz else domov_pripominky_seznam()})
        if cesta == "/api/karty":
            return self.json(karty_nacti("test=1" in dotaz))
        if cesta.startswith("/karty-obrazky/"):  # jen obrázky, na které některá karta odkazuje
            p = karta_obrazek(cesta[len("/karty-obrazky/"):])
            if p is None or not any(k["obrazek"] and karta_obrazek(urllib.parse.unquote(urllib.parse.urlsplit(k["obrazek"]).path[len("/karty-obrazky/"):])) == p
                                    for k in karty_nacti("test=1" in dotaz)["karty"]):
                return self.send_error(404)
        elif cesta.startswith("/design-system/"):
            p = bezpecna_cesta(DESIGN, cesta[len("/design-system/"):])
            if p is None or not p.endswith(DESIGN_PRIPONY):
                return self.send_error(404)
        elif cesta.startswith("/projekty/"):
            casti = cesta[len("/projekty/"):].split("/", 1)
            if casti[0] not in PROJEKTY:
                return self.send_error(404)
            koren = koren_projektu(casti[0])
            p = bezpecna_cesta(koren, casti[1] if len(casti) > 1 else "")
        else:
            p = bezpecna_cesta(APP, cesta.lstrip("/"))
        if p is None:
            return self.send_error(404)
        if os.path.isdir(p):
            if not cesta.endswith("/"):
                self.send_response(301)
                self.send_header("Location", cesta + "/")
                return self.end_headers()
            p = os.path.join(p, "index.html")
        if not os.path.isfile(p) or os.path.basename(p).startswith("."):
            return self.send_error(404)
        self.path = "/"  # obsah posíláme sami, ne přes translate_path
        try:
            f = open(p, "rb")
        except OSError:
            return self.send_error(404)
        with f:
            data = f.read()
        # Cache: písma a obrázky natrvalo, ostatní soubory se ověří (304), API zůstává no-store.
        if p.endswith((".woff2", ".png")):
            self._cache = "public, max-age=31536000, immutable"
        else:
            self._cache = "no-cache"
        st = os.stat(p)
        zmena = email.utils.formatdate(int(st.st_mtime), usegmt=True)
        gz = p.endswith(GZIP_PRIPONY) and len(data) > 1024 and "gzip" in (self.headers.get("Accept-Encoding") or "")
        etag = 'W/"%x-%x"' % (st.st_mtime_ns, st.st_size)
        inm = self.headers.get("If-None-Match")
        if (inm and etag in [x.strip() for x in inm.split(",")]) or (not inm and self.headers.get("If-Modified-Since") == zmena):
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Last-Modified", zmena)
            if p.endswith(GZIP_PRIPONY):
                self.send_header("Vary", "Accept-Encoding")
            return self.end_headers()
        if gz:
            data = zabalit(p, st, data)
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(p))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("ETag", etag)
        self.send_header("Last-Modified", zmena)
        if p.endswith(GZIP_PRIPONY):
            self.send_header("Vary", "Accept-Encoding")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        self.wfile.write(data)

    def do_HEAD(self):
        self.send_error(405)

    def do_POST(self):
        cesta = urllib.parse.urlsplit(self.path).path
        if cesta not in ("/api/ukol", "/api/odpoved", "/api/knihy", "/api/knihy/navrh", "/api/pripominka", "/api/souteze", "/api/plan", "/api/karta", "/api/domov-pripominky"):
            return self.send_error(405)
        # Jen z vlastní stránky: JSON a Origin (pokud je) ze stejného hostitele.
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"):
            return self.send_error(403)
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self.send_error(415)
        try:
            n = int(self.headers.get("Content-Length") or 0)
            d = json.loads(self.rfile.read(min(n, 50_000)) or b"{}")
            if cesta == "/api/odpoved":
                chyba = odpovez(d, "test=1" in urllib.parse.urlsplit(self.path).query.split("&"))
                return self.json({"ok": not chyba, **({"chyba": chyba} if chyba else {})}, 400 if chyba else 200)
            if cesta == "/api/karta":
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                radek, chyba = karta_odpovez(d, test)
                return self.json({"ok": False, "chyba": chyba} if chyba else {"ok": True, "test": test, "radek": radek}, 400 if chyba else 200)
            if cesta == "/api/knihy":
                pred = d.get("pred") if isinstance(d.get("pred"), dict) else None
                ok = knihy_zapis(str(d["path"]), str(d["op"]), d["data"], pred)
                return self.json({"ok": bool(ok)}, 200 if ok else 409 if ok is None else 400)
            if cesta == "/api/knihy/navrh":  # ?test=1 jen ověří
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                navrh, chyba = knihy_navrh(d, test)
                kod = {None: 200, "neplatná data": 400, "kniha neexistuje": 404}.get(chyba, 409)
                return self.json({"ok": False, "chyba": chyba} if chyba else {"ok": True, "test": test, "navrh": navrh}, kod)
            if cesta == "/api/pripominka":
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                radek, chyba = pripominka_do_fronty(d, test)
                if chyba:
                    return self.json({"ok": False, "chyba": chyba}, 409 if chyba == "duplicita" else 400)
                if radek.get("klic"):  # featura 2: appka potřebuje klíč pro Vrátit
                    return self.json({"ok": True, "test": True, "radek": radek} if test else {"ok": True, "klic": radek["klic"], "hned": bool(radek.get("hned"))})
                return self.json({"ok": True, "test": True, "radek": radek} if test else {"ok": True})
            if cesta == "/api/plan":  # Plán Továrny: jen čas kdy, ?test=1 jen ověří
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                soubor = plan_soubor(urllib.parse.urlsplit(self.path).query)
                if not soubor:
                    return self.json({"ok": False, "chyba": "neznámý plán"}, 404)
                pol, chyba = plan_kdy(d, test, soubor)
                if chyba:
                    return self.json({"ok": False, "chyba": chyba}, 404 if chyba == "položka neexistuje" else 400)
                return self.json({"ok": True, "test": test, "polozka": pol})
            if cesta == "/api/domov-pripominky":  # režim připomínek, ?test=1 jen ověří
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                ulozeno, chyba = domov_pripominky_zapis(d, test)
                return self.json({"ok": False, "chyba": chyba} if chyba else {"ok": True, "test": test, "ulozeno": ulozeno}, 400 if chyba else 200)
            if cesta == "/api/souteze":  # featura 3 a 5: jen přidání řádku do hlášení, ?test=1 jen ověří
                test = "test=1" in urllib.parse.urlsplit(self.path).query.split("&")
                radek, chyba = soutez_hlaseni(d, test)
                if chyba:
                    return self.json({"ok": False, "chyba": chyba}, 400)
                return self.json({"ok": True, "test": True, "radek": radek} if test else {"ok": True})
            text, hotovo = str(d["text"]), bool(d["hotovo"])
        except (ValueError, KeyError, TypeError):
            return self.send_error(400)
        if not odskrtni(text, hotovo):
            return self.json({"ok": False, "chyba": "úkol nenalezen"}, 404)
        return self.json({"ok": True})


def hlidej_kod(srv, interval=3):
    """Samonačtení: když se změní server.py, ověří, že jde přeložit, a server se v klidu
    spustí znovu sám (stejný proces, launchd nic nepozná). Rozbitý kód se nenačte, běží dál starý.
    Díky tomu po úpravách Domova není potřeba restart v účtu správce."""
    soubor = os.path.abspath(__file__)
    puvodni = os.stat(soubor).st_mtime
    while True:
        threading.Event().wait(interval)
        try:
            zmena = os.stat(soubor).st_mtime
            if zmena == puvodni:
                continue
            threading.Event().wait(1)  # ať je soubor dopsaný
            with open(soubor, encoding="utf-8") as f:
                compile(f.read(), soubor, "exec")
        except SyntaxError as e:
            print(f"server.py má chybu, běží dál stará verze: {e}", flush=True)
            puvodni = zmena
            continue
        except OSError:
            continue
        print("server.py se změnil, načítám novou verzi", flush=True)
        hlidej_kod.znovu = True
        srv.shutdown()  # serve_forever v hlavním vlákně skončí a to spustí novou verzi
        return


if __name__ == "__main__" and sys.argv[1:] == ["karty"]:  # kontrola karet pro Minii: co se ukáže a co server odmítl
    v = karty_nacti()
    for k in v["karty"]:
        print("ODPOVĚZENO" if k["odpoved"] else "ČEKÁ", k["id"], "·", k["otazka"], "" if k["obrazek"] else "(bez obrázku)")
    for o in v["odmitnute"]:
        print("POZOR", o["id"], "·", o["duvod"])
    print(v.get("chyba") or "%d karet, %d upozornění" % (len(v["karty"]), len(v["odmitnute"])))
    sys.exit(1 if v.get("chyba") or v["odmitnute"] else 0)
if __name__ == "__main__" and sys.argv[1:2] == ["pripominka"]:  # Minie mění stav: server.py pripominka <id> <stav>
    chyba = domov_pripominky_stav(*sys.argv[2:4]) if len(sys.argv) == 4 else "použití: server.py pripominka <id> <stav>"
    print(chyba or "zapsáno")
    sys.exit(1 if chyba else 0)
if __name__ == "__main__":
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    http.server.ThreadingHTTPServer.request_queue_size = 128  # výchozích 5 nestačí: při dávce obrázků se spojení odmítala
    srv = http.server.ThreadingHTTPServer((HOST, PORT), Obsluha)
    print(f"Domov běží na http://{HOST}:{PORT}/ (data z {MINIE})", flush=True)
    if os.environ.get("DOMOV_SAMONACTENI", "1") == "1":
        threading.Thread(target=hlidej_kod, args=(srv,), daemon=True).start()
        threading.Thread(target=hlidej_odhady, daemon=True).start()
    srv.serve_forever()
    if getattr(hlidej_kod, "znovu", False):
        srv.server_close()
        os.execv(sys.executable, [sys.executable, "-I", os.path.abspath(__file__)] + sys.argv[1:])
