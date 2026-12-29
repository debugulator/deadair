// Turns a stream of posts from many newsrooms into stories: one entry per event, with who is reporting it and how sure they sound.
import { mentions, norm, countryByName, findPlace } from "../core/geo.js";
import { claimed } from "./relations.js";

const H = 36e5, DAY = 24 * H;
const STOP = new Set(("the a an and or but of in on at to for from by with as is are was were be been being has have had he she it its his her their they them this that these those who whom what which when where why how will would could should can may might must do does did not no nor so than then there here into over under after before during amid about against between more most less least many much some any all each both other another such only own same just also very new says said say told tells tell according report reports reported reporting news live update updates latest breaking monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today yesterday tomorrow week weeks month months year years day days first last one two three four five six seven eight nine ten people man woman men women officials official president government minister prime reuters exclusive out up down off back still while if because through since until per via you your we our us i my me early late believe believes many amid near").split(" "));
// Different words for the same thing, so two newsrooms describing one event still match.
const SAME = { airstrike: "strike", airstrikes: "strike", attack: "strike", bomb: "strike", bombard: "strike", struck: "strike", raid: "strike", dead: "kill", death: "kill", die: "kill", dy: "kill", slain: "kill", quake: "earthquake", collision: "crash", derail: "crash", wildfire: "fire", blaze: "fire", bushfire: "fire", flood: "flood", hurricane: "storm", cyclone: "storm", typhoon: "storm", shoot: "shoot", shot: "shoot", gunman: "shoot", gunmen: "shoot", outage: "blackout", hack: "cyberattack" };
// Too common in this kind of news to show that two posts are about the same thing.
const COMMON = new Set(["@US", "kill", "strike", "shoot", "police", "officer", "state", "injur", "trump", "militar", "military", "warn", "call", "claim", "critic", "civilian"]);
// Opinion, sport, lifestyle and round-ups. They can be news, but they aren't breaking news.
const SOFT = /^(commentary|opinion|analysis|review|podcast|watch|photos?|best of|in opinion|explainer|quiz)\b|\bin opinion\b|\|\s*[A-Z][\p{L}'’.-]+(?: [A-Z][\p{L}'’.-]+){1,2}(?:\s*\||$)|\|\s*editorial|\b(podcast|recipes?|horoscope|crossword|album|box office|tv tonight|gift guide|celebrity|netflix|super bowl|playoffs?|touchdowns?|quarterback|nba|nfl|nhl|mlb|premier league|champions league|cricket|test match|goalscorer|points and|rebounds|innings|grand slam|coach|celtics|lakers|warriors|here's what to know|things to know|takeaways)\b/iu;
export const soft = t => SOFT.test(t);
const stem = w => { let s = w; if (s.length > 5) s = s.replace(/(?:ing|ies|ied|ed|es|s)$/, m => m === "ies" || m === "ied" ? "y" : ""); else if (s.length > 3) s = s.replace(/s$/, ""); if (s.length > 4) s = s.replace(/(.)\1$/, "$1"); return SAME[w] || SAME[s] || s; };

/** The words that identify a post, with countries as codes so "Cuban", "Havana" and "Cuba" all match. */
export function terms(text) {
  const plain = text.replace(/https?:\S+|\b\S+\.\w{2,4}\/\S+/g, " "), places = mentions(plain), out = new Map();
  let rest = plain; for (const p of places.filter(p => p.demonym || countryByName(plain.slice(p.i, p.e))).reverse()) rest = rest.slice(0, p.i) + " " + rest.slice(p.e);
  for (const w of norm(rest).split(" ")) if (w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)) { const s = stem(w); if (s.length > 2) out.set(s, 1); }
  for (const p of places) out.set("@" + p.cc, p.cc === "US" ? .5 : 1.7);
  return out;
}

const dot = (a, b) => { let n = 0; const [s, l] = a.size < b.size ? [a, b] : [b, a]; for (const [k, v] of s) n += v * (l.get(k) || 0); return n; };
const size = v => Math.sqrt([...v.values()].reduce((n, x) => n + x * x, 0)) || 1;

/** Group posts by what they're about. A place that many newsrooms are covering at once becomes one rolling story. */
export function group(posts) {
  const docs = posts.map(p => ({ p, t: terms(p.text) })).filter(d => d.t.size > 1), df = new Map(), hot = new Map(), total = Math.max(500, docs.length);
  for (const d of docs) for (const k of d.t.keys()) df.set(k, (df.get(k) || 0) + 1);
  for (const d of docs) { d.v = new Map([...d.t].map(([k, w]) => [k, w * Math.log(1 + total / df.get(k))])); d.n = size(d.v); }
  // Each newsroom counts at most three times, so one that covers a country all day can't make it look like breaking news by itself.
  for (const d of docs) for (const k of d.t.keys()) if (k[0] === "@" && k !== "@US") { const m = hot.get(k) || hot.set(k, new Map()).get(k); m.set(d.p.outlet, Math.min(3, (m.get(d.p.outlet) || 0) + 1)); }
  const rolling = [...hot].map(([k, m]) => [k, [...m.values()].reduce((a, b) => a + b, 0), m.size]).filter(([, n, o]) => n >= 18 && o >= 7).sort((a, b) => b[1] - a[1]).map(x => x[0]), out = [], big = new Map();
  for (const d of docs) {
    const k = rolling.find(r => d.t.has(r)); if (k) { const g = big.get(k) || big.set(k, { rolling: k.slice(1), docs: [], c: new Map() }).get(k); g.docs.push(d); for (const [x, v] of d.v) g.c.set(x, (g.c.get(x) || 0) + v / d.n); continue; }
    // Alike overall, and sharing at least two telling words, since one word plus a country matches too much.
    let best = null, top = .22;
    for (const g of out) { const s = dot(d.v, g.c) / (d.n * g.n); if (s > top && [...d.v.keys()].filter(k => !COMMON.has(k) && g.c.has(k)).length >= 2 + g.docs.some(x => x.p.outlet === d.p.outlet)) { top = s; best = g; } }
    if (!best) out.push(best = { docs: [], c: new Map(), n: 1 });
    best.docs.push(d); for (const [x, v] of d.v) best.c.set(x, (best.c.get(x) || 0) + v / d.n); best.n = size(best.c);
  }
  return [...big.values(), ...out];
}

const WIRE = new Set(["Reuters", "AP", "AFP"]);
/** The headline that says it best: close to what everyone is saying, recent, and written as a headline. */
function lead(g, now) {
  const n = size(g.c), rate = ({ p, v, n: m }) => dot(v, g.c) / (m * n) + (WIRE.has(p.outlet) ? .12 : 0) + .25 * Math.exp(-(now - p.time) / (8 * H)) - (p.text.length > 150 ? .15 : 0) - (/[?…]\s*$|^["“‘']|\blive$/i.test(p.text) ? .2 : 0) - (p.talk ? .15 : 0);
  return g.docs.reduce((a, b) => rate(b) > rate(a) ? b : a).p;
}
/** Remove link stubs and trailing "live" from a headline. */
export const tidy = t => t.replace(/\s*\b[\w-]+\.\w{2,4}\/\w+\s*$/, "").replace(/\s*[–—-]\s*live( updates)?$/i, "").replace(/\s+/g, " ").trim();
const HARD = { conflict: 1.6, disaster: 1.6, outage: 1.6, incident: 1.4 };

/** Stories from the past day, most newsworthy first. shared is what people are passing around on Mastodon. */
export function stories(news, { events = [], shared = [], now = Date.now() } = {}) {
  const posts = news.filter(p => p.time <= now && now - p.time < DAY && p.text?.length > 20 && !soft(p.text)), listed = new Map(); for (const e of events) for (const i of e.news || []) listed.set(i.url, e);
  const links = shared.map(s => ({ s, t: terms(s.title) }));
  return group(posts).map(g => {
    const items = g.docs.map(d => d.p).sort((a, b) => b.time - a.time), latest = new Map(); for (const i of items) if (!latest.has(i.outlet)) latest.set(i.outlet, i.time);
    const top = lead(g, now), first = items.at(-1), kinds = {}; for (const i of items) if (i.kind && !i.talk) kinds[i.kind] = (kinds[i.kind] || 0) + 1;
    const kind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || null, outlets = [...latest.keys()], claims = items.filter(i => claimed(i.text)).length, event = items.map(i => listed.get(i.url)).find(Boolean);
    const near = links.filter(l => g.rolling ? l.t.has("@" + g.rolling) : [...l.t.keys()].filter(k => g.c.has(k) && k !== "@US").length >= 3).map(l => l.s), sharers = near.reduce((n, s) => n + s.accounts, 0);
    const heat = [...latest.values()].reduce((n, t) => n + Math.exp(-(now - t) / (5 * H)), 0) * (HARD[kind] || 1) + Math.log2(1 + sharers) * .15 + Math.min(1, Math.max(0, ...items.map(i => i.deaths || 0)) / 40);
    return { id: first.url, title: tidy(top.text), url: top.url, by: top.outlet, items, outlets, first: first.time, last: items[0].time, kind, place: (items.find(i => i.place && !i.place.rough && i.kind) || items.find(i => i.place) || {}).place || findPlace(top.text), claims, official: event ? { src: event.src, id: event.id } : null, sharers, links: near.slice(0, 5), rolling: g.rolling || null, heat };
  }).filter(s => s.outlets.length > 1 || s.kind && s.items.some(i => i.kind && !i.talk) && now - s.first < 8 * H).sort((a, b) => b.heat - a.heat).slice(0, 60);
}
/** How well supported a story is, in words. Several newsrooms can be repeating one source, so this never says "confirmed". */
export function standing(s) {
  const n = s.outlets.length;
  if (s.official) return { level: 3, text: `Listed by ${s.official.src}` };
  if (n >= 2 && s.claims > s.items.length / 2) return { level: 1, text: `${n} newsrooms, mostly passing on claims` };
  return n === 1 ? { level: 0, text: `Only ${s.outlets[0]} so far` } : { level: n >= 4 ? 3 : 2, text: `${n} newsrooms` };
}
/** Stories that took off fast enough to interrupt someone for. */
export const breaking = (list, now = Date.now()) => list.filter(s => s.outlets.length >= 4 && now - s.first < 3 * H && now - s.last < H);
