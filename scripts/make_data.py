#!/usr/bin/env python3
"""Rebuild site/data/ from open reference data.

Usage: python3 scripts/make_data.py RAW_DIR
RAW_DIR holds, from Natural Earth (public domain) and OurAirports (public domain):
  ne_50m_admin_0_countries.json, ne_10m_admin_1_states_provinces.json,
  ne_10m_populated_places_simple.json, ne_10m_geography_marine_polys.json, airports.csv
and from the WRI Global Power Plant Database (CC BY 4.0): gppd.csv
Needs shapely, to find the middle of each sea: pip install shapely
"""
import csv, json, sys, pathlib, unicodedata, re

raw = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).resolve().parent.parent / "site" / "data"
out.mkdir(parents=True, exist_ok=True)


def dump(name, obj):
    p = out / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(name, round(p.stat().st_size / 1024), "KB")


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def r(v, n=2):
    return round(float(v), n)


def ring(pts):
    res = []
    for x, y in pts:
        p = [r(x), r(y)]
        if not res or res[-1] != p:
            res.append(p)
    return res if len(res) >= 4 else None


# Countries, each in one of six parts of the world. These follow the UN's list, except that the Middle East is its own part (Western Asia with
# Iran and Egypt) and Cyprus, Georgia, Armenia and Azerbaijan are with Europe. Antarctica and scattered ocean islands have none.
MIDEAST, EURO = {"IR", "EG"}, {"CY", "GE", "AM", "AZ"}


def world(p, iso):
    if iso in EURO:
        return "Europe"
    if iso in MIDEAST or p["SUBREGION"] == "Western Asia":
        return "Middle East"
    return p["REGION_UN"] if p["REGION_UN"] != "Antarctica" and "ocean" not in p["SUBREGION"] else ""


src = json.load(open(raw / "ne_50m_admin_0_countries.json"))
feats = []
for f in src["features"]:
    p, g = f["properties"], f["geometry"]
    iso = p["ISO_A2_EH"] if p["ISO_A2_EH"] not in ("-99", None) else p["ISO_A2"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    clean = []
    for poly in polys:
        rings = [q for q in (ring(x) for x in poly) if q]
        if rings:
            clean.append(rings)
    feats.append({
        "type": "Feature",
        "properties": {"cc": iso, "name": p["NAME_LONG"], "short": p["NAME"], "lon": r(p["LABEL_X"]),
                       "lat": r(p["LABEL_Y"]), "pop": int(p["POP_EST"] or 0),
                       "part": world(p, iso)},
        "geometry": {"type": "MultiPolygon", "coordinates": clean}})
# The source draws Crimea as part of Russia, which holds it. Most countries, and the reports read here, count it as Ukraine.
land = {f["properties"]["cc"]: f["geometry"]["coordinates"] for f in feats}
crimea = [p for p in land["RU"] if 32 < min(x for x, _ in p[0]) < 33 and 44 < min(y for _, y in p[0]) < 45]
for p in crimea:
    land["RU"].remove(p)
    land["UA"].append(p)
dump("countries.json", {"type": "FeatureCollection", "features": feats})

# Cities: [name, country code, lon, lat, population, is capital]
src = json.load(open(raw / "ne_10m_populated_places_simple.json"))
cities = []
for f in src["features"]:
    p = f["properties"]
    cap = 1 if p["adm0cap"] else 0
    if cap or p["pop_max"] >= 60000 or (p["pop_max"] >= 15000 and p["scalerank"] <= 6):
        in_crimea = p["iso_a2"] == "RU" and 32.4 < p["longitude"] < 36.7 and 44.3 < p["latitude"] < 46.2   # as for the borders above
        row = [p["name"], "UA" if in_crimea else p["iso_a2"], r(p["longitude"]), r(p["latitude"]), int(p["pop_max"]), cap]
        if p["nameascii"] and p["nameascii"] != p["name"]:
            row.append(p["nameascii"])
        cities.append(row)
cities.sort(key=lambda c: -c[4])
dump("cities.json", cities)

# Regions (states and provinces): {country: {normalised name: [lon, lat]}}
src = json.load(open(raw / "ne_10m_admin_1_states_provinces.json"))
regions = {}
for f in src["features"]:
    p = f["properties"]
    if p["latitude"] is None or not p["iso_a2"]:
        continue
    d = regions.setdefault(p["iso_a2"], {})
    names = [p["name"], p["name_en"], p["gn_name"], p["woe_name"]] + (p["name_alt"] or "").split("|")
    for n in names:
        k = norm(n)
        if k and k not in d:
            d[k] = [r(p["longitude"], 1), r(p["latitude"], 1)]
    if p["iso_a2"] == "US" and p["postal"]:
        d["#" + p["postal"]] = [r(p["longitude"], 1), r(p["latitude"], 1)]
dump("regions.json", regions)

# Seas, gulfs and straits: a point well inside each, and a rank from 0 (oceans) to 7 that says how far to zoom in before naming it.
from shapely.geometry import shape
from shapely.ops import polylabel

SPOT = {"North Pacific Ocean": (-150, 30), "South Pacific Ocean": (-125, -30), "North Atlantic Ocean": (-42, 32),
        "South Atlantic Ocean": (-14, -25), "Indian Ocean": (78, -22), "Southern Ocean": (20, -60), "Arctic Ocean": (-160, 78),
        "Mediterranean Sea": (18, 34.4)}
CALL = {"Cook Inlet": "Cook Inlet", "Bab el Mandeb": "Bab el-Mandeb", "Bahía de Campeche": "Bay of Campeche"}
seas = [("Strait of Hormuz", 56.4, 26.5, 4)]  # the source leaves this one out
for f in json.load(open(raw / "ne_10m_geography_marine_polys.json"))["features"]:
    p = f["properties"]
    if not p["name"] or p["scalerank"] > 7 or p["featurecla"] in ("river", "reef", "generic"):
        continue
    name = p["name"].title() if p["featurecla"] == "ocean" else CALL.get(p["name"]) or p["name_en"] or p["name"]
    if p["name"] == "Bab el Mandeb":
        p["scalerank"] = 4  # small, but ships through it make the news
    if name in SPOT:
        x, y = SPOT[name]
    else:
        g = shape(f["geometry"]).buffer(0)
        part = max(getattr(g, "geoms", [g]), key=lambda q: q.area)
        at = polylabel(part, tolerance=0.05 if part.area < 50 else 0.5)
        x, y = at.x, at.y
    seas.append((name, r(x), r(y), p["scalerank"]))
seas.sort(key=lambda s: (s[3], s[0]))
dump("seas.json", {"type": "FeatureCollection", "features": [
    {"type": "Feature", "properties": {"name": n, "rank": k}, "geometry": {"type": "Point", "coordinates": [x, y]}}
    for n, x, y, k in seas]})

# Airports, because network locations are named by airport code: {IATA: [lon, lat]}
air = {}
rank = {"large_airport": 0, "medium_airport": 1, "small_airport": 2}
rows = [x for x in csv.DictReader(open(raw / "airports.csv", encoding="utf-8")) if len(x["iata_code"]) == 3 and x["type"] in rank]
rows.sort(key=lambda x: (rank[x["type"]], x["scheduled_service"] != "yes"))
for x in rows:
    if x["type"] != "small_airport":
        air.setdefault(x["iata_code"], [r(x["longitude_deg"], 1), r(x["latitude_deg"], 1)])
dump("airports.json", air)

# Nuclear power plants: [name, country code, lon, lat, megawatts]
iso = {}
for f in json.load(open(raw / "ne_50m_admin_0_countries.json"))["features"]:
    p = f["properties"]
    iso[p["ADM0_A3"]] = iso[p["ISO_A3_EH"]] = p["ISO_A2_EH"]
plants = [x for x in csv.DictReader(open(raw / "gppd.csv", encoding="utf-8")) if x["primary_fuel"] == "Nuclear"]
dump("nuclear.json", [[x["name"].title() if x["name"].isupper() else x["name"], iso.get(x["country"], ""), r(x["longitude"], 3), r(x["latitude"], 3), round(float(x["capacity_mw"]))] for x in plants])
