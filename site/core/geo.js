// Reference data, distances, and finding places inside headlines.
import { memo } from "./memo.js";
import { ALIAS, DEMONYM, AREAS, TWINS, WIDE } from "./gazetteer.js";
export let countries;
export let airports;
let cities = [];
let regions = {};
const byKey = new Map(); // normalised name -> list of places
export const ctry = new Map(); // country code -> {name, lon, lat, part: which part of the world}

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
function addAreas() {
  for (const l of AREAS.split("\n")) {
    const [key, cc, lon, lat, name = key] = l.split("|");
    byKey.set(norm(key), [{ kind: "area", name, cc, lon: +lon, lat: +lat, pop: 1e6 }]);
  }
}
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
      part: p.part,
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
  addAreas();
  for (const w of WIDE) byKey.set(norm(w), [{ ...ctry.get("US"), kind: "wide" }]);
  for (const [name, cc, lon, lat, pop, cap, ascii] of cities) {
    const k = norm(name);
    if (SKIP.has(k) || k.length < 3) continue;
    const p = { kind: "city", name, cc, lon, lat, pop, cap };
    if (byKey.get(k)?.some(x => x.kind === "area")) continue;
    add(name, p);
    if (ascii && norm(ascii) !== k) add(ascii, p);
  }
  for (const l of TWINS.split("\n")) {
    const [name, cc, lon, lat] = l.split("|");
    add(name, { kind: "city", name, cc, lon: +lon, lat: +lat, pop: 1e5 });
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
const titled = s => s.replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/ (And|Of|The)\b/g, w => w.toLowerCase());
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
  [/\bfrom\b[^,.]{0,50}\b(territory|areas?|parts?) of\s*$/i, -5],
  [/\baccording to\s+(the\s+)?$/i, -6],
  [/\b(by|from|with|to|between)\s+(the\s+)?$/i, -2],
];
const SPEAKS =
  /^['’s]*\s+(says?|said|warns?|claims?|vows?|den(y|ies)|urges?|calls?|condemns?|accuses?|accused|blames?|blamed|threatens?|seeks?|wants?|hints?|calls?|called|insists?|weighs?|considers?|acknowledg\w+|rul(?:es|ed) out|rejects?|agrees?|announces?|expects?|exports?)\b/i;
// "Moscow and Kyiv accused each other" names two governments, not two places.
const BOTH = /^\s+and\s+\p{Lu}\p{L}+\s+(?:accus|agree|blam|exchang|swap|trad|sign)\w*/u;
// "Porto Belo, Santa Catarina, Brazil" isn't Porto, and "Xinjiang County, Shanxi" isn't Xinjiang.
const PART = /^(?:\s+\p{Lu}[\p{L}'’-]+){1,3},\s+(?:\p{Lu}[\p{L}'’ -]+,\s+)*(?=\p{Lu})/u;
const LANDS =
  /^\s+(?:\S+\s+)?(region|city|town|village|province|state|capital|coast|island|port|border|airport|waters|territory|base|air base|airspace)\b/i;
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
    const after = text.slice(h.e);
    if (/^\s+County\b/.test(after) && h.list[0].cc !== "US") return [];
    const local = h.list.filter(p => ccs.has(p.cc));
    if (h.list[0].kind === "city" && !local.length && ccs.size && PART.test(after)) return [];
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
export const mentions = memo(text =>
  hitsIn(text)
    .filter(h => h.p.cc && ctry.has(h.p.cc))
    .map(({ p, i, e }) => ({ cc: p.cc, i, e, demonym: !!p.demonym })),
);
/** Best guess at where a piece of text is about, or null. Set avoid to skip a country, and strict to ignore nationalities ("Israeli"). */
export function findPlace(text, { avoid, strict } = {}) {
  let best = null;
  for (const { p, i, e, order } of hitsIn(text)) {
    if (
      p.cc === avoid ||
      (strict && p.demonym && !LANDS.test(text.slice(e))) ||
      /^[-–](backed|led|run|linked|controlled)\b/i.test(text.slice(e))
    )
      continue;
    const pre = text.slice(0, i);
    const post = text.slice(e);
    let s = (p.kind === "country" ? 0 : 3) + (p.demonym ? -2.5 : 0) - order * 0.01;
    for (const [re, v] of BEFORE)
      if (re.test(pre)) {
        s += v;
        break;
      }
    if (SPEAKS.test(post) || BOTH.test(post)) s -= 5;
    if (p.kind === "country" && /^\s+border\b/i.test(post) && /\bnear (the )?$/i.test(pre)) s -= 6; // "near the Niger border" is on the other side of it
    if (ACTS.test(post)) s -= 3;
    if (/\b(questions?|concerns?|row|dispute|tensions|fears|talks) over (the )?$/i.test(pre)) s -= 9;
    if (!best || s > best.s) best = { s, p };
  }
  if (!best) return null;
  // "Moscow rules out a ceasefire" is about a government, not something that happened in the city.
  if (best.p.cap && best.s < 1 && ctry.has(best.p.cc)) best.p = ctry.get(best.p.cc);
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
const shared = k => byKey.get(k)?.some(p => p.kind === "country"); // Niger is a country and a Nigerian state
/** A region or town of one country named in a text, for a newsroom that doesn't say which country it means. sure is false for a bare name with nothing around it to show that it's a place. */
export function placeIn(cc, text) {
  const words = [...text.matchAll(/\p{L}[\p{L}\p{M}'’-]*/gu)];
  let best = null;
  for (let i = 0; i < words.length; i++) {
    if (!/^\p{Lu}/u.test(words[i][0])) continue;
    for (let n = Math.min(3, words.length - i); n > 0; n--) {
      const last = words[i + n - 1];
      const end = last.index + last[0].length;
      const raw = text.slice(words[i].index, end).replace(/['’]s$/, "");
      const k = norm(raw);
      if (/[,;:.()]/.test(raw) || k.length < 4 || SKIP.has(k) || GENERIC.test(k)) continue;
      const pre = text.slice(0, words[i].index);
      const post = text.slice(end);
      if (/^\s+Republic\b/i.test(post)) break;
      const called =
        /^\s+(state|province|region|district|county|governorate|department)\b/i.test(post) ||
        (n > 1 && /\s(state|province|region|district|county|governorate|department)$/i.test(raw));
      const sure = called || BEFORE.slice(0, 2).some(([re]) => re.test(pre)) || (!pre && /^:/.test(post));
      const spot = regions[cc]?.[k];
      const city = !spot && sure && byKey.get(k)?.find(p => p.cc === cc && p.kind === "city");
      if (!spot && !city) continue;
      const [lon, lat] = spot || [city.lon, city.lat];
      const score = (called ? 4 : 0) + (sure ? 2 : 0);
      if (!best || score > best.score)
        best = {
          score,
          called,
          sure,
          place: { name: `${titled(shared(k) ? k + " state" : k)}, ${ctry.get(cc).name}`, cc, lon, lat, rough: false },
        };
      i += n - 1; // "Blue Nile state" isn't also "Nile state"
      break;
    }
  }
  return best;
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
/** A spot as the map wants it. */
export const pt = (o, properties) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [o.lon, o.lat] },
  properties,
});
/** Whether a GeoJSON polygon or set of polygons covers a point. */
export const holds = (g, lon, lat) =>
  (g.type === "Polygon" ? [g.coordinates] : g.coordinates).some(
    p => inside(lon, lat, p[0]) && !p.slice(1).some(h => inside(lon, lat, h)),
  );
/** The nearest larger town, or null when there's none within reach (km). */
export function townNear(o, reach = 40) {
  let best = null;
  for (const [name, cc, lon, lat] of cities) {
    if (Math.abs(lat - o.lat) > reach / 111) continue;
    const d = km(o, { lon, lat });
    if (d < reach) [reach, best] = [d, { name, cc, lon, lat }];
  }
  return best;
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
/** The same, but a point just off the coast gets the nearest country. */
export const nearCc = memo(
  (lon, lat) =>
    ccAt(lon, lat) || [...ctry.values()].reduce((a, b) => (km({ lon, lat }, b) < km({ lon, lat }, a) ? b : a)).cc,
  (lon, lat) => lon + "," + lat,
);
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
