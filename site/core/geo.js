// Reference data, distances, and finding places inside headlines.
export let countries;
export let airports;
let cities = [];
let regions = {};
const byKey = new Map(); // normalised name -> list of places
export const ctry = new Map(); // country code -> {name, lon, lat}

export const norm = s =>
  (s || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const rad = Math.PI / 180;
export function km(a, b) {
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const ALIAS = {
  US: "us|u s|usa|america|united states of america",
  GB: "uk|u k|britain|great britain|england|scotland|wales|northern ireland",
  AE: "uae|u a e|emirates",
  KR: "s korea|south korea",
  KP: "n korea|north korea",
  CZ: "czech republic|czechia",
  CI: "ivory coast|cote d ivoire",
  CD: "dr congo|drc|democratic republic of congo|democratic republic of the congo",
  CG: "republic of the congo",
  RU: "russia",
  SY: "syria",
  IR: "iran",
  LA: "laos",
  VN: "vietnam",
  MM: "myanmar|burma",
  TR: "turkey|turkiye",
  MK: "north macedonia|macedonia",
  PS: "palestine|palestinian territories",
  SZ: "eswatini|swaziland",
  CV: "cape verde",
  TL: "east timor|timor leste",
  BA: "bosnia",
  CF: "central african republic",
  TW: "taiwan",
  VE: "venezuela",
  BO: "bolivia",
  TZ: "tanzania",
  MD: "moldova",
  BN: "brunei",
  SO: "somalia",
  SX: "sint maarten",
};
const DEMONYM = {
  US: "american",
  GB: "british|scottish|welsh",
  FR: "french",
  DE: "german",
  ES: "spanish",
  IT: "italian",
  RU: "russian",
  UA: "ukrainian",
  PL: "polish",
  TR: "turkish",
  GR: "greek",
  IL: "israeli",
  PS: "palestinian",
  LB: "lebanese",
  SY: "syrian",
  IQ: "iraqi",
  IR: "iranian",
  YE: "yemeni|houthi|houthis",
  SA: "saudi",
  JO: "jordanian",
  EG: "egyptian",
  LY: "libyan",
  SD: "sudanese",
  SS: "south sudanese",
  ET: "ethiopian",
  ER: "eritrean",
  SO: "somali",
  KE: "kenyan",
  NG: "nigerian",
  ML: "malian",
  NE: "nigerien",
  BF: "burkinabe",
  CD: "congolese",
  RW: "rwandan",
  ZA: "south african",
  MZ: "mozambican",
  AF: "afghan",
  PK: "pakistani",
  IN: "indian",
  BD: "bangladeshi",
  LK: "sri lankan",
  NP: "nepali|nepalese",
  MM: "burmese",
  TH: "thai",
  KH: "cambodian",
  VN: "vietnamese",
  PH: "philippine|filipino",
  ID: "indonesian",
  MY: "malaysian",
  CN: "chinese",
  TW: "taiwanese",
  JP: "japanese",
  KR: "south korean",
  KP: "north korean",
  AU: "australian",
  NZ: "new zealander",
  CA: "canadian",
  MX: "mexican",
  CU: "cuban",
  HT: "haitian",
  CO: "colombian",
  VE: "venezuelan",
  EC: "ecuadorian",
  PE: "peruvian",
  BR: "brazilian",
  CL: "chilean",
  AR: "argentine|argentinian",
  GE: "georgian",
  AM: "armenian",
  AZ: "azerbaijani",
  RS: "serbian",
  XK: "kosovan",
};
// Areas in the news that aren't countries or cities: name, country, longitude, latitude.
const AREAS = `Gaza|PS|34.43|31.48
Gaza Strip|PS|34.43|31.48
West Bank|PS|35.25|31.95
Khan Younis|PS|34.3|31.35
Rafah|PS|34.25|31.29
Jenin|PS|35.3|32.46
Golan Heights|SY|35.8|33
Crimea|UA|34.2|45.2
Donbas|UA|38|48.3
Darfur|SD|25|13.5
El Fasher|SD|25.35|13.63
Tigray|ET|39|14
Amhara|ET|38|11.6
Kashmir|IN|75|34
Sinai|EG|33.8|29.5
Red Sea|YE|40.5|17
Bab el-Mandeb|YE|43.3|12.6
Bab el-Mandeb Strait|YE|43.3|12.6
Crimean Bridge|UA|36.5|45.3
Black Sea|UA|33|44.5
Strait of Hormuz|IR|56.4|26.6
Persian Gulf|IR|51.5|27
Gulf of Aden|YE|48|12.5
Taiwan Strait|TW|119.5|24.5
South China Sea|PH|114|13
Hodeidah|YE|42.95|14.8
Taiz|YE|44.02|13.58
Mocha|YE|43.25|13.32
Kursk|RU|36.19|51.73
Belgorod|RU|36.59|50.6
Rakhine|MM|93.6|20
Balochistan|PK|66|28.5
Khyber Pakhtunkhwa|PK|71.5|34
Tenerife|ES|-16.5|28.3`;
// Parts of the US that news names without a state. They place a story in the country, not at a spot.
const WIDE =
  "East Coast|West Coast|Gulf Coast|Midwest|Northeast|Pacific Northwest|New England|Great Plains|Great Lakes|Deep South".split(
    "|",
  );
// Real cities whose names are ordinary words, surnames or first names.
const SKIP = new Set(
  (
    "of nice reading mobile police march most bath cork split same man best orange independence victoria union david hamilton jackson lincoln marshall sun university along bar van male tours san los new south north east west general central christian george lawrence warren columbia kent young date anna enterprise liberal normal hope surprise commerce media mission columbus kelly florence nancy georgetown salem vladimir sale rugby delta wilson johnson clinton cleveland arlington springfield richmond bay santa maria carolina guardian post times news force navy army guard bank gulf coast lake island mount port fort st " +
    "white black green brown gold silver eagle star king queen prince bishop major sergeant roman august may june aurora trinity imperial cambridge oxford durham newcastle lancaster york bristol kingston melbourne beyond is as us it at on in to by an a the and for who bo ho wa un ba li bern-ard barking alexander simon martin wayne euclid elizabeth concord grace chester"
  ).split(" "),
);
["melbourne", "bristol", "richmond", "victoria", "kingston"].forEach(x => SKIP.delete(x));

const add = (k, p) => {
  k = norm(k);
  if (k) byKey.has(k) ? byKey.get(k).push(p) : byKey.set(k, [p]);
};

export async function loadGeo() {
  const get = f => fetch(`data/${f}.json`).then(r => r.json());
  [countries, cities, regions, airports] = await Promise.all(["countries", "cities", "regions", "airports"].map(get));
  for (const f of countries.features) {
    const p = f.properties;
    const pl = {
      kind: "country",
      cc: p.cc,
      name: p.short.length < p.name.length && !p.short.includes(".") ? p.short : p.name,
      lon: p.lon,
      lat: p.lat,
    };
    if (p.cc && (!ctry.has(p.cc) || p.pop > ctry.get(p.cc).pop)) ctry.set(p.cc, { ...pl, pop: p.pop });
    add(p.name, pl);
    if (norm(p.short) !== norm(p.name)) add(p.short, pl);
    let b = [180, 90, -180, -90];
    for (const poly of f.geometry.coordinates)
      for (const [x, y] of poly[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    f.box = b;
  }
  for (const [cc, s] of Object.entries(ALIAS))
    s.split("|").forEach(k => ctry.has(cc) && !byKey.has(k) && add(k, ctry.get(cc)));
  for (const [cc, s] of Object.entries(DEMONYM))
    s.split("|").forEach(k => ctry.has(cc) && add(k, { ...ctry.get(cc), demonym: 1 }));
  for (const l of AREAS.split("\n")) {
    const [name, cc, lon, lat] = l.split("|");
    byKey.set(norm(name), [{ kind: "area", name, cc, lon: +lon, lat: +lat, pop: 1e6 }]);
  }
  for (const w of WIDE) byKey.set(norm(w), [{ ...ctry.get("US"), kind: "wide" }]);
  for (const [name, cc, lon, lat, pop, cap, ascii] of cities) {
    const k = norm(name);
    if (SKIP.has(k) || k.length < 3) continue;
    const p = { kind: "city", name, cc, lon, lat, pop, cap };
    if (byKey.get(k)?.some(x => x.kind === "area")) continue;
    add(name, p);
    if (ascii && norm(ascii) !== k) add(ascii, p);
  }
  for (const [k, [lon, lat]] of Object.entries(regions.US || {}))
    if (k.length > 3 && !k.startsWith("#") && k !== "washington" && k !== "georgia")
      add(k, { kind: "area", name: titled(k), cc: "US", lon, lat, pop: 9e5, state: 1 });
  // Regions of other countries. Many share a name with a person, a direction or a town, so hitsIn() only believes one when its country is named too.
  for (const [cc, list] of Object.entries(regions))
    if (cc !== "US" && ctry.has(cc))
      for (const [k, [lon, lat]] of Object.entries(list))
        if (
          k.length > 3 &&
          !SKIP.has(k) &&
          !GENERIC.test(k) &&
          !byKey.get(k)?.some(p => p.cc === cc || p.kind === "country" || p.kind === "area")
        )
          add(k, { kind: "region", name: titled(k), cc, lon, lat, pop: 1e5 });
}
const titled = s => s.replace(/\b[a-z]/g, c => c.toUpperCase());
const GENERIC =
  /^(((north|south|east|west)(ern)?|central|centre|upper|lower|capital|coast|highlands?|islands?|region|province|state|district|federal) ?)+$/;

const BEFORE = [
  [
    /\b(in|at|near|across|outside|over|inside|through|throughout|toward|towards)\s+((the|central|northern|southern|eastern|western|northeastern|northwestern|southeastern|southwestern|north|south|east|west)\s+)*$/i,
    4,
  ],
  [
    /\b(on|off|hits?|hitting|strikes?|striking|attacks?|attacking|against|rocks?|batters?|pounds?|bombs?|bombing|invades?|invading|blockades?|captures?|slams?|shakes?|targets?|targeting|kills? \w+ in)\s+((the|central|northern|southern|eastern|western)\s+)*$/i,
    3,
  ],
  [/\b(by|from|with|to|between)\s+(the\s+)?$/i, -2],
];
const SPEAKS =
  /^['’s]*\s+(says?|said|warns?|claims?|vows?|den(y|ies)|urges?|calls?|condemns?|accuses?|threatens?|seeks?|wants?|hints?|rejects?|agrees?|announces?|expects?|exports?)\b/i;
const ACTS =
  /^\s+(invades?|blockades?|captures?|strikes?|attacks?|launch(es)?|bombs?|fires?|intercepts?|hits?|kills?|military|army|forces?|troops|navy|drones?|missiles?|airstrikes?|air strikes?)\b/i;

/** Every place named in a text, as candidates with their positions. */
function hitsIn(text) {
  const words = [...text.matchAll(/\p{L}[\p{L}\p{M}.]*(?:['’]\p{L}+)?/gu)].map(m => ({
    w: m[0],
    i: m.index,
    e: m.index + m[0].length,
  }));
  const hits = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^\p{Lu}/u.test(words[i].w)) continue;
    for (let n = Math.min(4, words.length - i); n > 0; n--) {
      const last = words[i + n - 1];
      const raw = text.slice(words[i].i, last.e).replace(/['’]s$/, "");
      if (n > 1 && /[,;:!?()"“”]/.test(raw)) continue;
      const list = byKey.get(norm(raw));
      if (!list) continue;
      if (!/^[-–](flagged|born|based|registered|owned|made|funded)\b/i.test(text.slice(last.e)))
        hits.push({ list, i: words[i].i, e: words[i].i + raw.length, order: i });
      i += n - 1;
      break;
    }
  }
  const ccs = new Set(hits.flatMap(h => h.list.filter(p => p.kind === "country" || p.state).map(p => p.cc)));
  return hits.flatMap(h => {
    if (
      h.list[0].kind === "wide" &&
      (/^\s+of\b/.test(text.slice(h.e)) ||
        !/^(\p{Lu}\S+ ?)+$/u.test(text.slice(h.i, h.e)) ||
        [...ccs].some(c => c !== "US"))
    )
      return [];
    const local = h.list.filter(p => ccs.has(p.cc));
    const p = h.list.find(p => p.kind === "country") || local.sort((a, b) => b.pop - a.pop)[0] || h.list[0];
    if (
      p.kind === "region" &&
      !(
        local.length &&
        (BEFORE.slice(0, 2).some(([re]) => re.test(text.slice(0, h.i))) ||
          /,\s*$/.test(text.slice(0, h.i)) ||
          /^\s*(,|state\b|province\b|region\b|oblast\b|governorate\b|department\b|district\b)/i.test(text.slice(h.e)))
      )
    )
      return [];
    if (p.kind === "city" && !local.length && !p.cap && p.pop < 400000) return [];
    if (
      p.kind === "city" &&
      !p.cap &&
      p.pop < 120000 &&
      !BEFORE.slice(0, 2).some(([re]) => re.test(text.slice(0, h.i)))
    )
      return [];
    return [{ ...h, p }];
  });
}
/** Countries named in a text, in order, with positions. */
export const mentions = text =>
  hitsIn(text)
    .filter(h => h.p.cc && ctry.has(h.p.cc))
    .map(({ p, i, e }) => ({ cc: p.cc, i, e, demonym: !!p.demonym }));

/** Best guess at where a piece of text is about, or null. Set avoid to skip a country, and strict to ignore nationalities ("Israeli"). */
export function findPlace(text, { avoid, strict } = {}) {
  let best = null;
  for (const { p, i, e, order } of hitsIn(text)) {
    if (p.cc === avoid || (strict && p.demonym) || /^[-–](backed|led|run|linked|controlled)\b/i.test(text.slice(e)))
      continue;
    const pre = text.slice(0, i);
    const post = text.slice(e);
    let s = (p.kind === "country" ? 0 : 3) + (p.demonym ? -2.5 : 0) - order * 0.01;
    for (const [re, v] of BEFORE)
      if (re.test(pre)) {
        s += v;
        break;
      }
    if (SPEAKS.test(post)) s -= 5;
    if (ACTS.test(post)) s -= 3;
    if (!best || s > best.s) best = { s, p };
  }
  if (!best) return null;
  const { kind, name, cc, lon, lat } = best.p;
  return {
    name: kind === "country" || kind === "wide" || !ctry.get(cc) ? name : `${name}, ${ctry.get(cc).name}`,
    cc,
    lon,
    lat,
    rough: kind === "country" || kind === "wide",
    ...(kind === "wide" && { wide: true }),
  };
}
/** Countries and larger cities whose names start with (or contain) the query, for search. */
export function searchPlaces(q, max = 6) {
  const k = norm(q);
  if (k.length < 2) return [];
  const hit = (n, start) => (start ? norm(n).startsWith(k) : norm(n).includes(k));
  const C = [...ctry.values()].sort((a, b) => b.pop - a.pop);
  const lands = [...C.filter(c => hit(c.name, 1)), ...C.filter(c => !hit(c.name, 1) && hit(c.name))].slice(0, max);
  const towns = [];
  for (const [name, cc, lon, lat] of cities) {
    if (towns.length >= max) break;
    if (hit(name, 1) && ctry.has(cc)) towns.push({ name, cc, lon, lat });
  }
  return { lands, towns };
}

function inside(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** Country code at a point, or null at sea. */
export function ccAt(lon, lat) {
  for (const f of countries.features) {
    const b = f.box;
    if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
    if (f.geometry.coordinates.some(p => inside(lon, lat, p[0]) && !p.slice(1).some(h => inside(lon, lat, h))))
      return f.properties.cc;
  }
  return null;
}
export const regionPoint = (cc, name) => {
  const p = regions[cc]?.[norm(name)] || regions[cc]?.[name];
  return p ? { lon: p[0], lat: p[1] } : null;
};
/** Country code for a region name, if only one country has a region called that. */
export const regionCountry = name => {
  const k = norm(name);
  const hits = Object.keys(regions).filter(cc => regions[cc][k]);
  return hits.length === 1 ? hits[0] : null;
};
export const countryByName = n => (byKey.get(norm(n)) || []).find(p => p.kind === "country" && !p.demonym);
