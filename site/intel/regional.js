// The same ratings as for countries, worked out for states and provinces. Only things with a known spot count here.
import { DAY } from "../core/time.js";
import { areas, area, areaAt, areaByNumber, areasIn } from "../core/areas.js";
import { addEvents, tot, total, level } from "./analysis.js";
import { trust, supporters } from "./incidents.js";
import { warnings, SIGNS } from "./home.js";
import { RULES, signPoints, tollPoints as toll } from "./rules.js";

// Names in reports that cover several regions, or open sea. Putting them in one region would be a guess.
const VAGUE =
  /^(Darfur|Donbas|Kashmir|Sinai|Black Sea|Red Sea|Persian Gulf|Gulf of Aden|South China Sea|Taiwan Strait|Strait of Hormuz|Bab el-Mandeb( Strait)?)\b/;

/** The region something happened in, or null when that isn't known. */
export const placed = o =>
  o.rough || VAGUE.test(o.place || "")
    ? null
    : areaAt(o.lon, o.lat, { cc: o.cc || undefined, reach: o.cat === "quake" || o.cat === "storm" ? 80 : 25 });
/** The region an outage signal belongs to. The outage service numbers regions the same way as our borders. */
export const wired = s =>
  s.whole ? null : (s.ne && areaByNumber(s.ne)) || areaAt(s.lon, s.lat, { cc: s.cc || undefined, reach: 40 });

function tally({ events, wars, quiet, deaths, reports }, now, trend) {
  const out = new Map();
  const at = a => out.get(a.id) || out.set(a.id, { area: a, raw: {}, why: {} }).get(a.id);
  const add = (a, part, pts, why, repeats) => {
    if (a && pts > 0) tot(at(a), part, pts, why, repeats);
  };
  for (const [id, [n]] of Object.entries(deaths?.regions || {}))
    add(area(id), "conflict", toll(n), `${n.toLocaleString("en")} deaths from organised violence, ${span(deaths)}`);
  addEvents({ events, wars }, now, trend, e => (e.cat === "health" ? null : placed(e)), add, true);
  for (const q of quiet)
    if (!q.known)
      for (const s of q.signals) if (s.since <= now) add(wired(s), "internet", s.weight * RULES.internet, s.says);
  // Warning signs reported in one place, such as troops sent to a city. A tightening grip on power is about the whole country, wherever it's announced.
  const signs = new Map();
  if (reports)
    for (const { k, r, p, again } of warnings([...reports.wiki, ...reports.news], now, RULES.sign.days, trend)) {
      const a = k !== "grip" && placed({ ...p, place: p.name });
      if (!a) continue;
      const s = signs.get(a) || signs.set(a, {}).get(a);
      (s[k] ??= []).push(r);
      if (!again) s[k].events = (s[k].events || 0) + 1;
    }
  for (const [a, s] of signs) {
    for (const k in s)
      add(a, "home", signPoints(s[k].events || 1) * trust({ support: supporters(s[k]).length }), SIGNS[k].name);
    at(a).signs = s;
  }
  out.forEach(total);
  return out;
}
const MONTHS = "January February March April May June July August September October November December".split(" ");
/** The period the conflict data covers, in words. */
export const span = d => {
  const [a, b] = [d.from, d.to].map(x => x.split("-"));
  return `${MONTHS[a[1] - 1]}${a[0] === b[0] ? "" : " " + a[0]} to ${MONTHS[b[1] - 1]} ${b[0]}`;
};

/** Ratings for every region with something in it, highest first. */
export function rateRegions(data, now = Date.now()) {
  if (!areas) return [];
  const live = tally(data, now);
  const a = tally(data, now, true);
  const b = tally(data, now - DAY, true);
  return [...live.values()]
    .map(({ area: r, parts, score, signs }) => ({
      signs,
      id: r.id,
      cc: r.cc,
      name: r.name,
      lon: r.lon,
      lat: r.lat,
      parts,
      score,
      level: level(score),
      change: (a.get(r.id)?.score || 0) - (b.get(r.id)?.score || 0),
    }))
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
}

/** How badly the internet has dropped in each region: 1 for a dip, 2 for a quarter or more, 3 for half or more. */
export function dark(quiet, now = Date.now()) {
  const out = new Map();
  for (const q of quiet)
    if (!q.known)
      for (const s of q.signals) {
        const a = s.since <= now && wired(s);
        if (!a) continue;
        const l = s.drop >= 0.5 || s.kind === "cloud" ? 3 : s.drop >= 0.25 ? 2 : 1;
        out.set(a.id, Math.max(out.get(a.id) || 0, l));
      }
  return out;
}
/** The same for whole countries, from the worst signal anywhere inside. */
export function darkCountries(quiet, now = Date.now()) {
  const out = new Map();
  for (const q of quiet)
    if (!q.known && q.cc)
      for (const s of q.signals)
        if (s.since <= now) {
          const l = s.whole ? (s.drop >= 0.5 ? 3 : s.drop >= 0.25 ? 2 : 1) : 1;
          out.set(q.cc, Math.max(out.get(q.cc) || 0, l));
        }
  return out;
}

/** What to colour when countries are broken down: a level for each region, and which countries have enough regional data to split. The rest stay whole. */
export function breakdown(shade, { regional, quiet, deaths }, now = Date.now()) {
  const levels = new Map();
  const split = new Set();
  const many = cc => areasIn(cc).length > 1;
  if (shade === "risk") {
    const seen = new Map();
    for (const r of regional) {
      levels.set(r.id, r.level.sev);
      if (r.score >= 5) seen.set(r.cc, (seen.get(r.cc) || 0) + 1);
      if (r.level.sev && many(r.cc)) split.add(r.cc);
    }
    for (const [cc, n] of seen) if (n > 1) split.add(cc);
  } else if (shade === "net")
    for (const [id, l] of dark(quiet, now)) {
      levels.set(id, l);
      const cc = area(id).cc;
      if (many(cc)) split.add(cc);
    }
  else if (shade === "wars")
    for (const [id, [n]] of Object.entries(deaths?.regions || {})) {
      const a = area(id);
      const l = n >= 1000 ? 3 : n >= 100 ? 2 : n >= 25 ? 1 : 0;
      if (!a || !l) continue;
      levels.set(id, l);
      if (many(a.cc)) split.add(a.cc);
    }
  return { levels, split };
}

/** The parts of a country's official travel advice that name one of its regions. Longer names win, so "Baja California Sur" doesn't count as "Baja California". */
export function adviceNaming(a, blocks) {
  const plain = s =>
    " " +
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim() +
    " ";
  const mine = [a.name, ...a.also].map(plain);
  const rivals = areasIn(a.cc)
    .filter(x => x !== a)
    .flatMap(x => [x.name, ...x.also])
    .map(plain);
  const names = text => {
    let t = plain(text);
    for (const r of rivals) if (mine.some(m => r !== m && r.includes(m))) t = t.replaceAll(r, " | ");
    return mine.some(m => t.includes(m));
  };
  const out = [];
  let lead = "";
  let under = false;
  let section = "";
  for (const { tag, text } of blocks) {
    if (tag === "h2") {
      section = text;
      under = false;
      lead = "";
      continue;
    }
    if (!/advises? against/i.test(section)) continue;
    if (tag === "h3" || tag === "h4") {
      under = names(text);
      lead = "";
      continue;
    }
    if (tag === "p") lead = text;
    if (under || names(text)) out.push(tag === "li" && !under && lead ? `${lead.replace(/:\s*$/, ":")} ${text}` : text);
  }
  return [...new Set(out)].slice(0, 8);
}
