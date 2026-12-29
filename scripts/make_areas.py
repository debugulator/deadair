#!/usr/bin/env python3
"""Rebuild site/data/areas.json: the borders and names of states and provinces.

Usage: python3 scripts/make_areas.py NE_10M_ADMIN_1.geojson
Needs mapshaper on the path (npm install -g mapshaper). The input is Natural Earth's
ne_10m_admin_1_states_provinces, which is public domain.
"""
import collections, difflib, json, pathlib, re, subprocess, sys, tempfile, unicodedata

here = pathlib.Path(__file__).resolve().parent.parent / "site" / "data"
src = json.load(open(sys.argv[1]))["features"]


def norm(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


KASHMIR = "Part of the Kashmir dispute between India, Pakistan and China."
CLAIMED = "Russia claims this region and holds part of it. Most countries recognise it as Ukraine."
CRIMEA = "Held by Russia since 2014. Most countries recognise it as Ukraine."
GUYANA = "Venezuela claims this region. Guyana governs it."
NOTE = {"UA-43": CRIMEA, "UA-40": CRIMEA, "UA-09": CLAIMED, "UA-14": CLAIMED, "UA-23": CLAIMED, "UA-65": CLAIMED,
        "IN-JK": KASHMIR, "IN-LA": KASHMIR, "PK-JK": KASHMIR, "PK-GB": KASHMIR,
        "IN-AR": "China claims this region. India governs it.",
        "GE-AB": "Run by a Russian-backed breakaway government. Most countries recognise it as Georgia.",
        "MD-SN": "Run by a breakaway government. Internationally recognised as Moldova.",
        "IL-JM": "The status of East Jerusalem is disputed.",
        "IL-Z": "Includes the Golan Heights, which Israel holds and most countries recognise as Syria.",
        "SY-X01~": "A UN-monitored buffer zone between Israel and Syria.",
        "GY-PM": GUYANA, "GY-PT": GUYANA, "GY-BA": GUYANA, "GY-CU": GUYANA, "GY-UT": GUYANA, "GY-ES": GUYANA.replace("this region", "part of this region")}
# Places the source leaves without a country: code -> (country, name, note).
STRAY = {"SOL+00?": ("SO", "Somaliland", "Governs itself and claims independence. Most countries recognise it as Somalia."),
         "CYN+00?": ("CY", "Northern Cyprus", "Run by a government that only Turkey recognises."),
         "KAS+00?": ("IN", "Siachen Glacier", KASHMIR), "ESB-5132": ("CY", "Dhekelia", ""), "WSB-5133": ("CY", "Akrotiri", ""),
         "USG+00?": ("CU", "Guantánamo Bay", "A US naval base on land leased from Cuba, which objects to it."), "KAB+00?": ("KZ", "Baikonur", "")}
NAME = {"LB-JA": "South Lebanon", "LB-AS": "North Lebanon", "AF-PAN": "Panjshir", "AF-DAY": "Daykundi", "SD-DW": "West Darfur", "UA-21": "Zakarpattia", "UA-51": "Odesa", "UA-32": "Kyiv Oblast", "UA-30": "Kyiv City", "UA-43": "Crimea", "UA-23": "Zaporizhzhia",
        "SY-X01~": "Golan buffer zone", "US-DC": "District of Columbia", "PE-CUS": "Cusco", "RU-AL": "Altai Republic", "RU-ALT": "Altai Krai", "RU-MOS": "Moscow Oblast", "RU-MOW": "Moscow City",
        "RU-YEV": "Jewish Autonomous Oblast", "RU-LEN": "Leningrad Oblast", "MD-SN": "Transnistria", "CO-SAP": "San Andrés and Providencia", "EH-X01~": "Western Sahara"}
NAME2 = {("MX", "Distrito Federal"): "Mexico City", ("MX", "México"): "State of Mexico", ("SD", "Southern Darfur"): "South Darfur", ("SD", "Eastern Darfur"): "East Darfur", ("YE", "Sana'a"): "Sanaa Governorate", ("YE", "Amanat Al Asimah"): "Sanaa City", ("YE", "`Adan"): "Aden",
         ("YE", "Ta`izz"): "Taiz", ("YE", "Ma'rib"): "Marib", ("YE", "Sa`dah"): "Saada", ("YE", "Al Hudaydah"): "Hodeidah", ("YE", "Al Bayda'"): "Al Bayda", ("YE", "Al Dali'"): "Dhale", ("YE", "Amran"): "Amran",
         ("SD", "Northern"): "Northern State", ("SD", "Red Sea"): "Red Sea State"}
TRIM = re.compile(r"^(Autonomous Republic of|Republic of|State of|Province of|Department of|Region of|Governorate of) | (Prefecture|Departament|Department|Governorate|Voivodeship|Oblast|Region|Province|District|County|Municipality|Parish|State)$", re.I)


def label(p, cc, iso):
    if iso in NAME: return NAME[iso]
    if (cc, p["name"]) in NAME2: return NAME2[(cc, p["name"])]
    a, b = p["name"], TRIM.sub("", p["name_en"] or "").strip()
    if not b or cc in ("XK", "MT", "SI", "MK", "LV") or (norm(a) and difflib.SequenceMatcher(None, norm(a), norm(b)).ratio() < .5 and cc not in ("IL", "EG", "SO", "LY", "RU", "PK", "LK", "IQ", "CN", "CD", "BY", "CU", "RS", "CM", "CF", "HN", "SY", "YE", "GR", "TR", "AZ")): return a
    return b


out = []
for f in src:
    p = f["properties"]; code, cc, iso = p["adm1_code"], p["iso_a2"], p["iso_3166_2"] or ""; note = NOTE.get(iso, "")
    if code in STRAY: cc, name, note = STRAY[code]
    elif not p["name"] or cc in ("-1", "-99", None, "AQ"): continue
    else: name = label(p, cc, iso)
    if iso in ("UA-43", "UA-40"): cc = "UA"
    if cc == "EH": note = "Disputed between Morocco and the Polisario Front, which seeks independence."
    q = {"id": code, "cc": cc, "n": name, "x": round(p["longitude"], 2), "y": round(p["latitude"], 2)}
    alts = {norm(x): x for s in (p["name"], p["name_en"], p["name_alt"], p["gn_name"], p["woe_name"]) for x in re.split(r"[|/;]", s or "")}
    alts = sorted(k for k in alts if len(k) > 2 and k != norm(name) and len(k) < 50)
    if alts: q["a"] = "|".join(alts)
    if note: q["d"] = note
    out.append({"type": "Feature", "properties": q, "geometry": f["geometry"]})
# Where the English names of two places clash, use what each is called locally.
count = collections.Counter((f["properties"]["cc"], f["properties"]["n"]) for f in out); local = {f["properties"]["adm1_code"]: f["properties"]["name"] for f in src}
for f in out:
    q = f["properties"]
    if count[(q["cc"], q["n"])] > 1 and local[q["id"]]: q["n"] = local[q["id"]]
with tempfile.TemporaryDirectory() as t:
    json.dump({"type": "FeatureCollection", "features": out}, open(t + "/areas.json", "w"), ensure_ascii=False)
    subprocess.run(["mapshaper", t + "/areas.json", "-simplify", "variable", "interval=Math.min(6000, Math.max(300, Math.sqrt(this.area) / 36))", "keep-shapes", "-o", str(here / "areas.json"), "format=topojson", "quantization=20000"], check=True)
topo = json.load(open(here / "areas.json"))
topo["objects"]["areas"]["geometries"].sort(key=lambda g: (g["properties"]["cc"], g["properties"]["n"]))
topo["objects"]["areas"]["geometries"] = [g for g in topo["objects"]["areas"]["geometries"] if g.get("type")]
topo.pop("bbox", None)
(here / "areas.json").write_text(json.dumps(topo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(out), "regions", round((here / "areas.json").stat().st_size / 1024), "KB")
