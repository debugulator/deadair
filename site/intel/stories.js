// Turns a stream of posts from many newsrooms into stories: one entry per event, with who is reporting it and how sure they sound.
import { memo } from "../core/memo.js";
import { DAY, HOUR as H } from "../core/time.js";
import { mentions, norm, countryByName, findPlace } from "../core/geo.js";
import { labour } from "../core/happened.js";
import { isNews } from "../core/text.js";
import { claimed } from "./relations.js";

const STOP = new Set(
  "the a an and or but of in on at to for from by with as is are was were be been being has have had he she it its his her their they them this that these those who whom what which when where why how will would could should can may might must do does did not no nor so than then there here into over under after before during amid about against between more most less least many much some any all each both other another such only own same just also very new says said say told tells tell according report reports reported reporting news live update updates latest breaking monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today yesterday tomorrow week weeks month months year years day days first last one two three four five six seven eight nine ten people man woman men women officials official president government minister prime reuters exclusive out up down off back still while if because through since until per via you your we our us i my me early late believe believes many amid near".split(
    " ",
  ),
);
// Different words for the same thing, so two newsrooms describing one event still match.
const SAME = {
  airstrike: "strike",
  airstrikes: "strike",
  attack: "strike",
  bomb: "strike",
  bombard: "strike",
  struck: "strike",
  raid: "strike",
  dead: "kill",
  death: "kill",
  die: "kill",
  dy: "kill",
  slain: "kill",
  quake: "earthquake",
  collision: "crash",
  derail: "crash",
  wildfire: "fire",
  blaze: "fire",
  bushfire: "fire",
  flood: "flood",
  hurricane: "storm",
  cyclone: "storm",
  typhoon: "storm",
  noreaster: "storm",
  blizzard: "storm",
  shoot: "shoot",
  shot: "shoot",
  gunman: "shoot",
  gunmen: "shoot",
  outage: "blackout",
  hack: "cyberattack",
};
// Too common in this kind of news to show that two posts are about the same thing.
const COMMON = new Set([
  "@US",
  "kill",
  "strike",
  "shoot",
  "police",
  "officer",
  "state",
  "injur",
  "trump",
  "militar",
  "military",
  "warn",
  "call",
  "claim",
  "critic",
  "civilian",
]);
// Opinion, sport, lifestyle and round-ups. They can be news, but they aren't breaking news.
const SOFT =
  /^(commentary|opinion|analysis|review|podcast|watch|photos?|best of|in opinion|explainer|quiz)\b|\bin opinion\b|\|\s*[A-Z][\p{L}'’.-]+(?: [A-Z][\p{L}'’.-]+){1,2}(?:\s*\||$)|\|\s*editorial|\b(podcast|recipes?|horoscope|crossword|album|box office|tv tonight|gift guide|celebrity|netflix|super bowl|playoffs?|touchdowns?|quarterback|nba|nfl|nhl|mlb|premier league|champions league|cricket|test match|goalscorer|points and|rebounds|innings|grand slam|coach|concussion|soccer star|holiday bowl|rose bowl|guitarist|gone cold|cold case|charts that|graphics (?:desk|team)|our photographers|visual stories|in maps|year in (?:review|pictures|photos)|defined the year|celtics|lakers|warriors|here's what to know|things to know|takeaways)\b/iu;
export const soft = memo(t => SOFT.test(t));
// Words that make a story urgent: harm to people, fighting, disasters, unrest, emergencies and things going down.
const GRAVE =
  /\b(kill(s|ed)?|dead|deaths|death toll|shot (dead|and)|(was|were|been) shot|shooting|gunm[ae]n|attack(s|ed|ing)?|(air ?)?strikes?(?! (a )?(deal|agreement|balance|chord))|bomb(s|ed|ing|ings)?|missiles?|shelling|explosions?|exploded|blast|war|troops|warships?|invasion|invades?|riots?|unrest|clashes|tear gas|curfew|coup|martial law|state of emergency|evacuat\w+|collapsed?|rescuers?|crash(es|ed)?|derail(s|ed|ment)|(earth)?quake|storms?|nor.?easter|blizzard|hurricane|typhoon|cyclone|tornado(es)?|flood(s|ed|ing)?|wildfires?|erupt(s|ed|ion)|outbreak|epidemic|hostages?|outages?|blackouts?|cyber[- ]?(attack|security incident)\w*|data breach|hack(ed|ers)|retaliat\w+|cease-?fire|hormuz|nuclear|airspace|protest(s|ers))\b|\bflights\b.{0,50}\b(cancel|ground|halt)/i;
const MONEY =
  /\b(pmi|bonds?|stakes?|ipo|shares|stocks|profits?|earnings|fx|hedging|investors?|manufacturing|gdp|inflation|interest rates?|yuan|rupee|exports?|tariffs?|space launches)\b/i;
export const grave = memo(t => GRAVE.test(t) && !labour(t) && !soft(t));
/** A post that makes its story urgent: grave, and about now. An old murder case has the same words as a new one. */
const pressing = p => !p.old && grave(p.text);
const stem = w => {
  let s = w;
  if (s.length > 5) s = s.replace(/(?:ing|ies|ied|ed|es|s)$/, m => (m === "ies" || m === "ied" ? "y" : ""));
  else if (s.length > 3) s = s.replace(/s$/, "");
  if (s.length > 4) s = s.replace(/(.)\1$/, "$1");
  return SAME[w] || SAME[s] || s;
};

/** The words that identify a post, with countries as codes so "Cuban", "Havana" and "Cuba" all match. */
export const terms = memo(text => {
  const plain = text.replace(/\bnor[’'‘]?easter/gi, "noreaster").replace(/https?:\S+|\b\S+\.\w{2,4}\/\S+/g, " ");
  const places = mentions(plain);
  const out = new Map();
  let rest = plain;
  for (const p of places.filter(p => p.demonym || countryByName(plain.slice(p.i, p.e))).reverse())
    rest = rest.slice(0, p.i) + " " + rest.slice(p.e);
  for (const w of norm(rest).split(" "))
    if (w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)) {
      const s = stem(w);
      if (s.length > 2) out.set(s, 1);
    }
  for (const p of places) out.set("@" + p.cc, p.cc === "US" ? 0.5 : 1.7);
  return out;
});

const dot = (a, b) => {
  let n = 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  for (const [k, v] of s) n += v * (l.get(k) || 0);
  return n;
};
const size = v => Math.sqrt([...v.values()].reduce((n, x) => n + x * x, 0)) || 1;

/** Group posts by what they're about. A place that many newsrooms are covering at once becomes one rolling story. */
export function group(posts) {
  const docs = posts.map(p => ({ p, t: terms(p.text) })).filter(d => d.t.size > 1);
  const df = new Map();
  const hot = new Map();
  const total = Math.max(500, docs.filter(d => !d.p.home).length);
  // Local newsrooms join stories and start their own, but the big ones decide which words are common and which places are rolling stories.
  const wide = docs.filter(d => !d.p.home);
  for (const d of wide) for (const k of d.t.keys()) df.set(k, (df.get(k) || 0) + 1);
  for (const d of docs) {
    d.v = new Map([...d.t].map(([k, w]) => [k, w * Math.log(1 + total / (df.get(k) || 1))]));
    d.n = size(d.v);
  }
  // Each newsroom counts at most three times, so one that covers a country all day can't make it look like breaking news by itself.
  for (const d of wide)
    for (const k of d.t.keys())
      if (k[0] === "@" && k !== "@US") {
        const m = hot.get(k) || hot.set(k, new Map()).get(k);
        m.set(d.p.outlet, Math.min(3, (m.get(d.p.outlet) || 0) + 1));
      }
  const urgent = k => {
    const l = wide.filter(d => d.t.has(k));
    return l.filter(d => pressing(d.p)).length >= l.length * 0.3;
  };
  const rolling = [...hot]
    .map(([k, m]) => [k, [...m.values()].reduce((a, b) => a + b, 0), m.size])
    .filter(([k, n, o]) => n >= 18 && o >= 7 && urgent(k))
    .sort((a, b) => b[1] - a[1])
    .map(x => x[0]);
  const out = [];
  const big = new Map();
  const add = (g, d) => {
    g.docs.push(d);
    for (const [x, v] of d.v) {
      g.c.set(x, (g.c.get(x) || 0) + v / d.n);
      g.seen?.set(x, (g.seen.get(x) || 0) + 1);
    }
  };
  const loose = [];
  for (const d of [...wide, ...docs.filter(d => d.p.home)]) {
    const k = rolling.find(r => d.t.has(r));
    if (k) add(big.get(k) || big.set(k, { rolling: k.slice(1), docs: [], c: new Map(), seen: new Map() }).get(k), d);
    else loose.push(d);
  }
  for (const g of big.values()) g.n = size(g.c);
  const users = new Map(); // telling word -> the groups that use it, so a post is only compared with groups it shares words with
  for (const d of loose) {
    // A post about a rolling story doesn't always name the place, so go by the words that story keeps using.
    const home =
      ![...d.t.keys()].some(k => k[0] === "@" && k !== "@US") &&
      [...big.values()].find(
        g =>
          dot(d.v, g.c) / (d.n * g.n) > 0.2 &&
          [...d.v.keys()].filter(k => k !== "@US" && g.seen.get(k) >= Math.max(3, g.docs.length * 0.03)).length >= 3,
      );
    if (home) {
      add(home, d);
      continue;
    }
    // Alike overall, and sharing at least two telling words, since one word plus a country matches too much.
    const telling = [...d.v.keys()].filter(k => !COMMON.has(k));
    let best = null;
    let top = 0.22;
    for (const [i, n] of sharing(users, telling)) {
      const g = out[i];
      if (n < 2 || (n < 3 && g.docs.some(x => x.p.outlet === d.p.outlet))) continue;
      const s = dot(d.v, g.c) / (d.n * g.n);
      if (s > top || (s === top && best && i < best.i)) {
        top = s;
        best = g;
      }
    }
    if (!best) out.push((best = { i: out.length, docs: [], c: new Map(), n: 1 }));
    for (const k of telling) if (!best.c.has(k)) (users.get(k) || users.set(k, []).get(k)).push(best.i);
    add(best, d);
    best.n = size(best.c);
  }
  return [...big.values(), ...joined(out, users, add)];
}
/** How many of these words each group uses, for the groups that use any. users says which groups use a word. */
function sharing(users, words) {
  const n = new Map();
  for (const k of words) for (const i of users.get(k) || []) n.set(i, (n.get(i) || 0) + 1);
  return n;
}
/** The first posts about something can be too different to match until more arrive, so join stories that turned out alike. */
function joined(out, users, add) {
  const gone = new Set();
  for (const a of out) {
    if (gone.has(a)) continue;
    const near = sharing(users, a.c.keys());
    for (let j = out.length - 1; j > a.i; j--) {
      const b = out[j];
      if (!(near.get(j) >= 3) || gone.has(b) || a.docs.length + b.docs.length < 3) continue;
      if (dot(a.c, b.c) / (a.n * b.n) < 0.2) continue;
      for (const k of b.c.keys())
        if (!a.c.has(k)) for (const i of users.get(k) || []) near.set(i, (near.get(i) || 0) + 1);
      for (const d of b.docs) add(a, d);
      a.n = size(a.c);
      gone.add(b);
    }
  }
  return out.filter(g => !gone.has(g));
}

const WIRE = new Set(["Reuters", "AP"]);
const EXPLAINS =
  /^a guide to\b|\b(what we know|what to know|what (?:happened|happens) next|how we got here|explained)\b|\b(?:CEO|chief|minister|president|professor|expert) on [^,.]*$|^(?:here[’']s|why|how|what)\b/i;
/** Round-ups, old cases, talk and reactions. They belong to a story but never speak for it while anything else can. */
const beside = p => !!(p.old || p.reaction || p.talk) || (!!p.kind && !isNews(p)) || EXPLAINS.test(p.text);
/** The headline that says it best: close to what everyone is saying, recent, and written as a headline. */
function lead(g, now) {
  const n = size(g.c);
  const rate = ({ p, v, n: m }) =>
    dot(v, g.c) / (m * n) +
    (WIRE.has(p.outlet) ? 0.12 : 0) +
    0.25 * Math.exp(-(now - p.time) / (8 * H)) -
    (p.text.length > 150 ? 0.15 : 0) -
    (/[?…:]\s*$|^["“‘']|\blive$|\b(?:is|are) (?:tracking|following)\b/i.test(p.text) ? 0.2 : 0) -
    (p.talk ? 0.15 : 0) -
    (beside(p) ? 0.5 : 0) +
    (grave(p.text) ? 0.3 : 0) -
    (MONEY.test(p.text) ? 0.3 : 0);
  const big = g.docs.filter(d => !d.p.home);
  const all = big.length > 2 ? big : g.docs;
  const plain = all.filter(d => !beside(d.p));
  let best = null;
  let top = -Infinity;
  for (const d of plain.length ? plain : all) {
    const s = rate(d);
    if (s > top) [top, best] = [s, d];
  }
  return best.p;
}
/** Remove link stubs and trailing "live" from a headline. */
export const tidy = t => {
  const s = clean(t);
  if (s.length <= 150) return s;
  const cut = s.match(/^.{40,}?[.!?](?=\s+["“\p{Lu}])/u)?.[0];
  return cut && cut.length < s.length && !/\b(Mr|Mrs|Ms|Dr|Gen|Gov|Sen|Rep|St|U\.S|U\.K|U\.N)\.$/.test(cut) ? cut : s;
};
const clean = t =>
  t
    .replace(/\s*(📷|📸|🎥).*$/su, "")
    .replace(/\s*\b[\w-]+\.\w{2,4}\/\w+\s*$/, "")
    .replace(/\s*[–—-]\s*live( updates)?$/i, "")
    .replace(/\s+/g, " ")
    .replace(/ ([.,!?])(?= |$)/g, "$1")
    .trim();
/** Where a story is: the place in its headline, or the one its posts name most. */
function where(top, items) {
  const own = top.place || findPlace(top.text);
  if (own && ((!own.rough && own.cc !== "US") || own.wide || own.name.includes(","))) return own;
  const n = new Map();
  const named = items.filter(i => i.place).length;
  for (const { place: p } of items)
    if (p && (p.cc !== "US" || p.name.includes(","))) {
      const x = n.get(p.name) || n.set(p.name, { p, n: 0 }).get(p.name);
      x.n++;
    }
  const best = [...n.values()].sort((a, b) => b.n - a.n)[0];
  return best && best.n * 3 >= named && best.n * 5 >= items.length && (best.n > 1 || items.length < 3)
    ? best.p
    : own || null; // one stray mention in a big story doesn't place it
}
const HARD = { conflict: 1.6, disaster: 1.6, outage: 1.6, incident: 1.4 };

/** Stories from the past day, most newsworthy first. shared is what people are passing around on Mastodon. */
export function stories(news, { events = [], shared = [], now = Date.now() } = {}) {
  const posts = news.filter(p => p.time <= now && now - p.time < DAY && p.text?.length > 20 && !soft(p.text));
  const listed = new Map();
  for (const e of events) for (const i of e.news || []) listed.set(i.url, e);
  const links = shared.map(s => ({ s, t: terms(s.title) }));
  return group(posts)
    .flatMap(g => {
      const items = g.docs.map(d => d.p).sort((a, b) => b.time - a.time);
      const latest = new Map();
      for (const i of items) if (!latest.has(i.outlet)) latest.set(i.outlet, i.time);
      const first = items.at(-1);
      const urgent = items.filter(pressing).length >= items.length * 0.4;
      // Most groups are one post that never became a story, so stop here before the slower steps.
      if (!(
        latest.size >= 8 ||
        (urgent && latest.size > 1) ||
        (items.some(i => i.kind && !i.talk) && now - first.time < 8 * H)
      ))
        return [];
      const top = lead(g, now);
      const kinds = {};
      for (const i of items) if (i.kind && !i.talk) kinds[i.kind] = (kinds[i.kind] || 0) + 1;
      const kind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const outlets = [...latest.keys()];
      const claims = items.filter(i => claimed(i.text)).length;
      const event = items.map(i => listed.get(i.url)).find(Boolean);
      const near = links
        .filter(l =>
          g.rolling ? l.t.has("@" + g.rolling) : [...l.t.keys()].filter(k => g.c.has(k) && k !== "@US").length >= 3,
        )
        .map(l => l.s);
      const sharers = near.reduce((n, s) => n + s.accounts, 0);
      const heat =
        [...latest.values()].reduce((n, t) => n + Math.exp(-(now - t) / (5 * H)), 0) *
          (HARD[kind] || 1) *
          (urgent ? 1 : 0.5) +
        Math.log2(1 + sharers) * 0.15 +
        Math.min(1, Math.max(0, ...items.map(i => i.deaths || 0)) / 40);
      return {
        id: first.url,
        title: tidy(top.text),
        url: top.url,
        by: top.outlet,
        items,
        outlets,
        first: first.time,
        last: items[0].time,
        kind,
        place: where(top, items),
        urgent,
        claims,
        official: event ? { src: event.src, id: event.id } : null,
        sharers,
        links: near.slice(0, 5),
        rolling: g.rolling || null,
        heat,
      };
    })
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 60);
}
/** Whether something people are sharing is about danger, or about a story that's already here. Being popular isn't enough. */
export function relevant(text, list) {
  if (grave(text)) return true;
  const mine = [...terms(text).keys()].filter(k => k !== "@US");
  return list.some(s => s.urgent && mine.filter(k => terms(s.title).has(k)).length >= 3);
}
/** How well supported a story is, in words. Several newsrooms can be repeating one source, so this never says "confirmed". */
export function standing(s) {
  const n = s.outlets.length;
  if (s.official) return { level: 3, text: `Listed by ${s.official.src}` };
  if (n >= 2 && s.claims > s.items.length / 2) return { level: 1, text: `${n} newsrooms, mostly passing on claims` };
  return n === 1
    ? { level: 0, text: `Only ${s.outlets[0]} so far` }
    : { level: n >= 4 ? 3 : 2, text: `${n} newsrooms` };
}
/** An urgent story that reached its fourth newsroom within the past hour. This is what lights up the logo. */
export const lit = (list, now = Date.now()) =>
  breaking(list, now).some(s => {
    const first = new Map();
    for (const i of s.items) first.set(i.outlet, Math.min(i.time, first.get(i.outlet) ?? Infinity));
    return s.urgent && now - [...first.values()].sort((a, b) => a - b)[3] < H;
  });
/** Stories that took off fast enough to interrupt someone for. */
export const breaking = (list, now = Date.now()) =>
  list.filter(s => s.outlets.length >= 4 && now - s.first < 3 * H && now - s.last < H);
