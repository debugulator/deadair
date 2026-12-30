// Turns the raw feeds into ratings and a short briefing. Plain rules, no AI, so every point can be explained.
import { DAY, HOUR as H } from "../core/time.js";
import { ctry, km } from "../core/geo.js";
import { pressure, SIGNS } from "./home.js";
import { describe, severity, trust, backing } from "./incidents.js";
import { naming } from "./naming.js";
import { MAX, LABEL, RULES, fade, signPoints } from "./rules.js";
import { lasting } from "./blueprint.js";
import { warningsFor, average, allWarned } from "./travel.js";
import { SEV, CHOKES } from "../config.js";

export const LEVELS = [
  { min: 60, sev: 3 },
  { min: 35, sev: 2 },
  { min: 15, sev: 1 },
].map(l => ({ ...l, ...SEV[l.sev] }));
export const level = score => LEVELS.find(l => score >= l.min) || { min: 0, sev: 0, name: "Low", color: "#5b6f92" };
const cap = (n, max) => Math.min(max, n);
const days = t => Math.max(0.25, (t - Date.now()) / DAY);

/** A chance over any period, restated as the chance over the next 30 days, so short and long bets compare fairly. */
const monthly = m => 1 - (1 - Math.min(0.995, m.p)) ** (30 / Math.min(365, Math.max(10, days(m.end))));

/** Names the long-running conflict instead of saying "at war", because the source list also covers cartel and gang violence. */
export function standing({ tier, names = [] }) {
  const n = names[0];
  const kind = /drug war|gang|cartel/i.test(n || "")
    ? "Cartel and gang violence"
    : tier === 1
      ? "Major armed conflict"
      : "Armed conflict";
  return `${kind}${n ? ` (${n})` : ""}: ${tier === 1 ? "10,000" : "1,000"} or more deaths this year or last`;
}
/** What one event listed by an agency adds to a rating, as [part, points, reason, repeats], or null. Set trend to leave out feeds whose history is incomplete. */
export function weigh(e, now, trend, region) {
  // A declaration counts in full for as long as it's in force, however old its headlines are.
  if (e.declared) {
    const d = e.declared;
    const R = RULES.declared;
    return d.since > now || (d.ended && d.ended <= now) || e.time > now
      ? null
      : [
          "disaster",
          (region ? (d.local ? R.local : R.state) : d.local ? R.nation / 2 : R.nation) * trust(d),
          `${e.title}, ${d.support > 2 && d.sources.length < 2 ? "from an official source" : d.sources.length === 1 ? `only ${d.sources[0]} so far` : `${d.sources.length} sites`}`,
        ];
  }
  const official = !!e.warning;
  if ((e.began ?? e.time) > now || (!e.ongoing && now - e.time > RULES.days * DAY)) return null;
  if (trend && official) return null; // expired warnings leave the feed, so any warning would look like a rise
  if (e.cat === "health") return ["health", RULES.disease[e.sev === 2 ? 2 : 1], e.title];
  if (e.sev < 2 && e.cat === "quake" && e.mag < RULES.quake) return null;
  return [
    "disaster",
    official
      ? RULES.warning[e.sev === 3 ? 3 : 2]
      : e.sev === 1 && e.cat === "fire"
        ? RULES.fire
        : e.sev === 2 && e.cat === "drought"
          ? RULES.drought
          : RULES.event[e.sev],
    e.title,
    official,
  ];
}
/**
 * Add up events for each country or region. at(e) says which one an event belongs to, or null.
 * An event in the news is worth its severity, times how well supported it is, times how recent it is. Repeating a headline changes only the second.
 */
export function addEvents({ events, wars = {} }, now, trend, at, add, region = false) {
  const by = new Map();
  const held = new Map();
  const states = new Set(events.filter(e => e.declared && !e.declared.ended && !e.declared.local).map(e => e.place));
  for (const e of events) {
    const k = at(e);
    if (!k) continue;
    if (!e.items) {
      const p = weigh(e, now, trend, region);
      if (!p) continue;
      if (e.declared && !region) {
        held.set(k, (held.get(k) || 0) + 1);
        if (held.get(k) > RULES.declared.most) continue;
      }
      add(k, ...p);
      continue;
    }
    for (const set of e.incidents || [e.items]) {
      const seen = set.filter(i => i.time <= now && !(trend && i.live));
      const d = seen.length && describe(seen, e.cat);
      const left = d && !(d.type === "emergency" && states.has(e.place)) ? fade((now - d.first) / DAY) : 0; // headlines about a declaration that is already counted add nothing
      if (left) (by.get(k) || by.set(k, []).get(k)).push({ e, d, share: left * trust(d) });
    }
  }
  for (const [k, list] of by) {
    // Being attacked by another country is grave because it's a new war. After the first attack, or in a war already counted, more of them count as ordinary strikes.
    let fresh = !wars[list[0].e.cc];
    for (const { e, d, share } of list.sort((a, b) => severity(b.d) * b.share - severity(a.d) * a.share)) {
      const type = d.type === "foreign" && !fresh ? "strike" : d.type;
      if (type === "foreign") fresh = false;
      add(
        k,
        e.cat === "conflict" ? "conflict" : "disaster",
        severity(d, type) * share,
        `${naming(d, e.place, e.rough)}, ${backing(d)}`,
        false,
        `${e.id}@${d.first}`,
      );
    }
  }
}
/** Add points and a reason. One storm brings a separate warning for every zone it crosses, so repeats of a warning add a quarter each, up to double. */
export function tot(c, part, pts, why, repeats, key = why) {
  const list = (c.why[part] ??= []);
  const same = repeats && list.find(w => w.title === why);
  if (same) {
    same.n++;
    if (same.n > RULES.warning.most) pts = 0;
    else pts *= RULES.warning.share;
    same.pts += pts;
    same.why = `${why} in ${same.n} areas`;
  } else list.push({ pts, why, title: why, n: 1, key });
  c.raw[part] = (c.raw[part] || 0) + pts;
}
/** Raw points as capped, labelled parts and a total out of 100. */
export function total(c) {
  c.parts = Object.keys(MAX)
    .filter(k => c.raw[k])
    .map(k => ({
      key: k,
      name: LABEL[k],
      pts: Math.round(cap(c.raw[k], MAX[k])),
      max: MAX[k],
      raw: c.raw[k],
      items: c.why[k].sort((a, b) => b.pts - a.pts),
      why: c.why[k].slice(0, k === "home" ? 5 : 3).map(w => w.why),
    }))
    .filter(p => p.pts > 0);
  c.score = cap(
    c.parts.reduce((n, p) => n + p.pts, 0),
    100,
  );
  return c;
}
/** Points per country at a moment in time. */
function tally({ events, quiet, wars, markets, advice = {}, travel, reports, blueprint }, now, trend) {
  const out = new Map();
  const add = (cc, part, pts, why, repeats, key) => {
    if (!cc || !ctry.has(cc) || pts <= 0) return;
    const c = out.get(cc) || out.set(cc, { cc, raw: {}, why: {} }).get(cc);
    tot(c, part, pts, why, repeats, key);
  };
  for (const [cc, w] of Object.entries(wars)) add(cc, "conflict", RULES.war[w.tier === 1 ? 1 : 2], standing(w));
  addEvents({ events, wars }, now, trend, e => e.cc, add);
  for (const q of quiet)
    if (!q.known && q.since <= now)
      add(q.cc, "internet", q.score * RULES.internet, `${q.name.split(",")[0]} went quiet`);
  for (const m of markets)
    if (m.dir && m.ccs?.length) {
      const p = trend ? Math.min(0.99, Math.max(0.001, m.p - (m.day || 0) * (now < Date.now() - 12 * H ? 1 : 0))) : m.p;
      const at = { ...m, p: m.dir > 0 ? p : 1 - p };
      if (m.dir < 0 && !m.holds) continue; // "will there be a ceasefire" says little about danger; "will it hold" does
      for (const cc of m.ccs) add(cc, "markets", monthly(at) * RULES.market, m.title);
    }
  if (reports)
    for (const c of pressure(
      [...reports.wiki, ...reports.news],
      quiet,
      now,
      RULES.sign.days,
      trend,
      lasting(blueprint),
    ))
      for (const k of c.kinds) {
        const goals = c.signs[k].filter(i => i.plan).length;
        add(
          c.cc,
          "home",
          signPoints(c.weight[k]) * trust({ support: c.support[k] }),
          SIGNS[k].name +
            (goals
              ? `, from ${goals === c.signs[k].length ? "" : "reports and "}${goals} Project 2025 goal${goals === 1 ? "" : "s"}`
              : ""),
        );
      }
  if (!trend)
    for (const cc of allWarned({ advice, travel })) {
      const l = warningsFor(cc, { advice, travel }, now).filter(w => !w.old);
      const n = l.length;
      for (const w of l)
        if (average(l) >= 0.5) add(cc, "advice", w.pts / n, `${w.by}: ${w.words[0].toLowerCase()}${w.words.slice(1)}`);
    }
  out.forEach(total);
  return out;
}

/** What moved a rating between two moments: [{part, by, items: [{why, by, fresh}]}], biggest part first, listing only what pushed the same way. */
function moves(a, b) {
  const pts = (c, k) => c?.parts.find(p => p.key === k)?.pts || 0;
  return Object.keys(MAX)
    .map(part => {
      const by = pts(a, part) - pts(b, part);
      const was = new Map((b?.why[part] || []).map(i => [i.key, i]));
      const items = (a?.why[part] || []).map(i => {
        const old = was.get(i.key);
        was.delete(i.key);
        return { why: i.why, by: i.pts - (old?.pts || 0), fresh: !old };
      });
      for (const i of was.values()) items.push({ why: i.why, by: -i.pts, fresh: false });
      return {
        part,
        by,
        items: items.filter(i => i.by * by > 0.05).sort((x, y) => Math.abs(y.by) - Math.abs(x.by)),
      };
    })
    .filter(m => m.by && m.items.length)
    .sort((x, y) => Math.abs(y.by) - Math.abs(x.by));
}
/** Why a rating moved, in one or two sentences. Uses only what the change itself is worked out from, so it can't name something that added nothing. */
export function because(r) {
  const up = r.change > 0;
  const bare = w => w.replace(/, (?:only .+ so far|\d+ sources\b.*)$/, "");
  const main = (r.moves || []).filter(m => m.by > 0 === up).filter((m, i) => !i || (i === 1 && Math.abs(m.by) >= 3));
  // A rating falls as time passes since an attack or disaster. Say only that. Naming the event, and its deaths, next to a falling number would read as if they mattered less.
  const EVENTS = ["conflict", "disaster", "health"];
  const past = up ? [] : main.filter(m => EVENTS.includes(m.part));
  const fading = past.length ? ["The main events behind this rating are now more than a day old."] : [];
  return main
    .filter(m => up || !EVENTS.includes(m.part))
    .map(({ part, items }) => {
      const l = items.slice(0, 2).filter((x, i) => !i || Math.abs(x.by) >= Math.abs(items[0].by) / 3);
      const what = l.map(i => (up ? i.why : bare(i.why)));
      if (part === "internet")
        return `${list(items.slice(0, 3).map(i => i.why.replace(/ went quiet$/, "")))} went quiet online.`;
      if (part === "markets") return `The odds went ${up ? "up" : "down"}: “${what[0]}”`;
      if (part === "home")
        return up
          ? `Reports of a warning sign at home: ${what[0].toLowerCase()}.`
          : `The reports of a warning sign at home are older now: ${what[0].toLowerCase()}.`;
      return l[0].fresh ? `${what.join(". ")}.` : `More support for this: ${what[0]}.`;
    })
    .concat(fading)
    .join(" ");
}
/** Ratings for every country, highest first. change compares like with like: now against 24 hours ago. */
export function rate(data, now = Date.now()) {
  const today = tally(data, now);
  const a = tally(data, now, true);
  const b = tally(data, now - DAY, true);
  return [...today.values()]
    .map(c => ({
      ...c,
      name: ctry.get(c.cc).name,
      lon: ctry.get(c.cc).lon,
      lat: ctry.get(c.cc).lat,
      level: level(c.score),
      change: (a.get(c.cc)?.score || 0) - (b.get(c.cc)?.score || 0),
      moves: moves(a.get(c.cc), b.get(c.cc)),
    }))
    .filter(c => c.score > 0)
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
}

/** Finish a phrase with a full stop, unless it already ends in one of its own. */
export const end = s => (/[.?!…]$/.test(s) ? s : s + ".");
const list = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1));
const pct = p => (p < 0.01 ? "under 1%" : p > 0.99 ? "over 99%" : Math.round(p * 100) + "%");
export { pct };
const SHAKY = { quake: "a strong earthquake", storm: "a storm", flood: "a flood", conflict: "conflict" };
/** The points a person would want first. Each rule gives [text, what it opens], or nothing. */
const POINTS = [
  function rising({ ratings }) {
    const [r] = ratings.filter(x => x.change >= 8 && x.level.sev > 0).sort((a, b) => b.change - a.change);
    return (
      r && [
        `${r.name} is rising fastest, up ${r.change} points in a day to ${r.score}. ${because(r)}`.trim(),
        { cc: r.cc },
      ]
    );
  },
  function severe({ ratings }) {
    const l = ratings.filter(r => r.level.sev === 3);
    const names = l.slice(0, 5).map(r => r.name);
    if (l.length > 5) names.push(`${l.length - 5} more`);
    return (
      l.length && [
        `${l.length === 1 ? "One country is" : l.length + " countries are"} rated severe: ${list(names)}.`,
        { cc: l[0].cc },
      ]
    );
  },
  function home({ home = [] }, now) {
    const h = home.find(c => c.kinds.length >= 2 && now - c.last < 3 * DAY);
    return (
      h && [
        `${h.name}'s government is showing ${h.kinds.length} of 5 warning signs at home: ${list(h.kinds.map(k => SIGNS[k].name.toLowerCase()))}.`,
        { cc: h.cc },
      ]
    );
  },
  function deadliest({ events }, now) {
    const [w] = events
      .filter(e => e.items)
      .flatMap(e => e.items.map(i => ({ i, e })))
      .filter(({ i }) => now - i.time < 2 * DAY && i.deaths >= 5)
      .sort((a, b) => b.i.deaths - a.i.deaths);
    if (!w) return null;
    const t = w.i.text.length > 150 ? w.i.text.slice(0, 149).replace(/\s+\S*$/, "") + "…" : w.i.text;
    return [`Deadliest report in two days: ${t}`, { id: w.e.id }];
  },
  function quake({ events }, now) {
    const [q] = events.filter(e => e.cat === "quake" && e.mag && now - e.time < DAY).sort((a, b) => b.mag - a.mag);
    return q && [`Strongest earthquake today: magnitude ${q.mag.toFixed(1)}, ${q.place}.`, { id: q.id }];
  },
  function storms({ events }) {
    const l = events.filter(e => e.cat === "storm" && e.ongoing && !e.declared); // a state of emergency over a storm isn't a tropical storm
    return (
      l.length && [
        `${l.length === 1 ? "One tropical storm is" : l.length + " tropical storms are"} active: ${list(l.slice(0, 3).map(s => s.title.replace(/^Tropical Cyclone /i, "")))}.`,
        { id: l[0].id },
      ]
    );
  },
  function quiet({ quiet }) {
    const l = quiet.filter(x => !x.known);
    const odd = l.find(x => !x.causes.length);
    return (
      l.length && [
        `${l.length === 1 ? "One place has" : l.length + " places have"} gone quiet online.${odd ? ` ${odd.name} has no reported cause.` : ""}`,
        { id: (odd || l[0]).id },
      ]
    );
  },
  function nuclear({ near = [] }) {
    const [p] = near;
    if (!p) return null;
    const [h] = p.hits;
    const more = near.length - 1;
    return [
      `${p.plant.name} nuclear plant: ${h ? `${SHAKY[h.e.cat]} reported ${h.d} km away` : "the internet nearby has gone quiet"}.${more ? ` ${more} more ${more === 1 ? "plant has" : "plants have"} danger nearby.` : ""}`,
      { plant: p.plant.id },
    ];
  },
  function travel({ advice = {} }, now) {
    const [w] = Object.values(advice)
      .filter(a => a.level >= 3 && now - a.changed < 2 * DAY)
      .sort((a, b) => b.changed - a.changed);
    return (
      w && [`The UK changed its travel warning for ${ctry.get(w.cc)?.name}: ${end(w.note || w.words[0])}`, { cc: w.cc }]
    );
  },
  function odds({ markets }) {
    const [m] = markets
      .filter(x => Math.abs(x.day) >= 0.03)
      .sort((a, b) => Math.abs(b.day) * Math.log(b.vol) - Math.abs(a.day) * Math.log(a.vol));
    return (
      m && [
        `Biggest market move: “${m.title}” is ${m.day > 0 ? "up" : "down"} ${Math.round(Math.abs(m.day) * 100)} points in a day to ${pct(m.p)}.`,
        { tab: "markets" },
      ]
    );
  },
];
export const brief = (data, now = Date.now()) =>
  POINTS.map(rule => rule(data, now))
    .filter(Boolean)
    .map(([text, go]) => ({ text, go }));

/** Reports logged per day for the last seven days, oldest first. Uses only the daily log, whose coverage is steady. */
export function perDay(reports, now = Date.now()) {
  const today = Math.floor(now / DAY);
  const seen = new Set();
  const out = Array.from({ length: 7 }, (_, i) => ({ day: (today - 6 + i) * DAY, conflict: 0, incident: 0 }));
  for (const r of reports) {
    const i = Math.floor(r.time / DAY) - today + 6;
    if (i < 0 || i > 6 || seen.has(r.text)) continue;
    seen.add(r.text);
    if (r.kind in out[i]) out[i][r.kind]++;
  }
  return out;
}

const near = (o, list, d) =>
  list
    .map(x => ({ x, d: km(o, x) }))
    .filter(y => y.d <= d)
    .sort((a, b) => a.d - b.d);
/** Real violence, not a threat, protest or troop movement. */
const violent = e =>
  e.cat === "conflict" && (!e.incidents || e.incidents.some(s => describe(s, e.cat).type !== "tension"));
const recent = (e, now, days) => e.ongoing || (e.time <= now && now - e.time < days * DAY);
/** Nuclear plants with something dangerous close by. Only events with a known spot count, not ones placed at a country's centre. */
export function plantsAtRisk(plants, events, quiet, now = Date.now()) {
  const danger = events.filter(
    e =>
      !e.rough &&
      !e.declared && // a state of emergency covers a whole state, so its spot on the map says nothing about distance
      recent(e, now, 3) &&
      (violent(e) || (e.cat === "quake" && e.mag >= 5.5) || ((e.cat === "storm" || e.cat === "flood") && e.sev >= 2)),
  );
  return plants
    .flatMap(p => {
      const hits = near(p, danger, 150).filter(
        ({ x, d }) => d <= (x.cat === "conflict" ? 80 : x.cat === "quake" ? (x.mag >= 7 ? 150 : 75) : 100),
      );
      const dark = near(
        p,
        quiet.filter(q => !q.known),
        60,
      );
      return hits.length || dark.length
        ? [
            {
              plant: p,
              hits: hits.slice(0, 3).map(h => ({ e: h.x, d: Math.round(h.d) })),
              dark: dark.slice(0, 1).map(h => ({ q: h.x, d: Math.round(h.d) })),
            },
          ]
        : [];
    })
    .sort((a, b) => (a.hits[0]?.d ?? 999) - (b.hits[0]?.d ?? 999));
}
/** How things stand around each shipping chokepoint. */
export function chokepoints(events, markets, now = Date.now()) {
  return CHOKES.map(c => {
    const hits = near(
      c,
      events.filter(e => e.cat === "conflict" && !e.rough && recent(e, now, 7)),
      450,
    );
    const reports = hits.reduce(
      (n, h) =>
        n +
        (h.x.incidents ? h.x.incidents.filter(s => s.some(i => i.time <= now && now - i.time < 7 * DAY)).length : 1),
      0,
    );
    const odds = markets.filter(m => m.dir > 0 && c.re.test(m.title));
    return {
      ...c,
      reports,
      hits: hits.slice(0, 4).map(h => ({ e: h.x, d: Math.round(h.d) })),
      odds,
      sev: reports >= 5 ? 3 : reports >= 2 ? 2 : reports || odds.some(o => o.p >= 0.25) ? 1 : 0,
    };
  }).sort((a, b) => b.sev - a.sev || b.reports - a.reports);
}
/** Counts per slice of time, for the scrubber. */
export function histogram(events, from, to, slices) {
  const out = Array.from({ length: slices }, (_, i) => ({
    t: from + ((to - from) * i) / slices,
    conflict: 0,
    other: 0,
  }));
  const step = (to - from) / slices;
  const put = (x, k) => {
    if (x.dayOnly) {
      const d = Math.floor(x.time / DAY) * DAY;
      const a = Math.max(0, Math.floor((d - from) / step));
      const b = Math.min(slices - 1, Math.floor((Math.min(d + DAY, to) - 1 - from) / step));
      for (let i = a; i <= b; i++) out[i][k] += 1 / (b - a + 1);
      return;
    } // only the day is known, so spread it over that day
    const i = Math.floor((x.time - from) / step);
    if (i >= 0 && i < slices) out[i][k]++;
  };
  for (const e of events)
    if (e.items) e.items.forEach(x => put(x, e.cat === "conflict" ? "conflict" : "other"));
    else if (!e.ongoing) put(e, "other");
  return out;
}
