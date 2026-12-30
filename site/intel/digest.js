// The daily digest: the past 24 hours three ways. Worked out from what the rest of the site already knows, whenever someone looks.
import { OUTLETS } from "../config.js";
import { DAY, HOUR as H } from "../core/time.js";
import { ctry, nearCc } from "../core/geo.js";
import { describe, supporters } from "./incidents.js";
import { grave, terms } from "./stories.js";
import { warningsFor, allWarned } from "./travel.js";

export const PARTS = ["Americas", "Middle East", "Europe", "Asia", "Africa", "Oceania"];
export const partOf = cc => ctry.get(cc)?.part || "";
export const NEWSROOMS = Object.keys(OUTLETS).length;
export const MOVED = 5; // points in a day before a change is worth mentioning
const FEW = 3; // sources, at most, for something to count as barely covered
const DEADLY = 10;

const byReach = (a, b) => b.outlets.length - a.outlets.length || b.heat - a.heat;
/** The stories most newsrooms have. */
export const covered = (D, n = 5) => [...D.stories].sort(byReach).slice(0, n);

/** Other headlines from one story that say something different from its lead and from each other. */
export function angles(s, n = 3) {
  const said = [terms(s.title)];
  const by = new Set([s.by]);
  const out = [];
  for (const i of [...s.items].sort((a, b) => grave(b.text) - grave(a.text) || b.time - a.time)) {
    if (out.length >= n) break;
    if (i.talk || by.has(i.outlet) || i.text.length < 40 || i.text.length > 170 || /[?:…]\s*$/.test(i.text)) continue;
    const t = terms(i.text);
    const same = said.some(x => [...t.keys()].filter(k => x.has(k)).length > Math.min(t.size, x.size) * 0.45);
    if (same) continue;
    said.push(t);
    by.add(i.outlet);
    out.push(i);
  }
  return out;
}

/** Deadly events of the past day, worst first: [{e, deaths, sources, text, url, time}]. */
export function deadly(D, now) {
  return D.events
    .filter(e => e.items)
    .flatMap(e =>
      (e.incidents || [e.items]).map(set => {
        const recent = set.filter(i => i.time <= now && now - i.time < DAY);
        const d = recent.length && describe(recent, e.cat);
        if (!d?.deaths) return null;
        const best = recent.filter(i => i.deaths === d.deaths).sort((a, b) => a.text.length - b.text.length)[0];
        return best && { e, deaths: d.deaths, sources: supporters(set).length, text: best.text, time: best.time };
      }),
    )
    .filter(Boolean)
    .sort((a, b) => b.deaths - a.deaths);
}
export const overlooked = (D, now) => deadly(D, now).filter(x => x.deaths >= DEADLY && x.sources <= FEW);

/** Countries whose rating moved, biggest first. */
export const movers = D =>
  D.ratings
    .filter(r => Math.abs(r.change) >= MOVED && (r.level.sev || r.score - r.change >= 15))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.score - a.score);

/** States of emergency: declared in the past day, lifted in the past day, and how many are in force. */
export function emergencies(D, now) {
  const all = D.events.filter(e => e.declared);
  const live = all.filter(e => !e.declared.ended);
  return {
    held: live.length,
    fresh: live.filter(e => now - e.declared.since < DAY),
    over: all.filter(e => e.declared.ended && now - e.declared.ended < DAY),
  };
}

/** Travel warnings that changed in the past two days. */
export const warned = (D, now) =>
  allWarned(D)
    .flatMap(cc =>
      warningsFor(cc, D, now)
        .filter(w => w.pts && !w.old && w.changed <= now && now - w.changed < 2 * DAY)
        .map(w => ({ ...w, cc })),
    )
    .sort((a, b) => b.changed - a.changed);

/** The biggest move in betting odds, or null. */
export const swing = (markets, least = 0.05) =>
  markets
    .filter(m => Math.abs(m.day) >= least)
    .sort((a, b) => Math.abs(b.day) * Math.log(b.vol) - Math.abs(a.day) * Math.log(a.vol))[0] || null;

const strongest = (D, now) =>
  D.events.filter(e => e.cat === "quake" && e.mag && now - e.time < DAY).sort((a, b) => b.mag - a.mag)[0] || null;

const TROUBLE = ["minor", "major", "critical"];
const count = l => ({ up: l.filter(x => x.state !== "down").length, all: l.length });
const recent = l => l.filter(x => x.state === "down" && Date.now() - x.since < DAY).length; // some sites are offline for months
/** The state of the internet in one set of places: what went quiet, and how many of the big networks' sites are working. */
function wires(quiet, pops, regions) {
  const nets = new Map();
  for (const r of regions) if (r.state !== "unknown") nets.set(r.net, [...(nets.get(r.net) || []), r]);
  return {
    quiet: quiet.filter(q => !q.known),
    cdn: { ...count(pops), fresh: recent(pops) },
    clouds: count([...nets.values()].flat()),
    nets: [...nets].map(([name, l]) => ({ name, ...count(l) })),
    old: regions.filter(r => r.state === "down" && r.known).length,
  };
}
/** The state of the internet everywhere, with the services that report problems of their own. */
export const internet = D => ({
  ...wires(D.quiet, D.pops, D.regions),
  services: { all: D.services.length, bad: D.services.filter(s => TROUBLE.includes(s.level)) },
});

/** The day in each part of the world, always in the same order, plus stories that belong to no single one. */
export function places(D, now) {
  const deaths = deadly(D, now).filter(x => x.deaths >= 5);
  const soe = emergencies(D, now);
  const warnings = warned(D, now);
  const stories = [...D.stories].sort(byReach);
  const at = o => partOf(o.cc || nearCc(o.lon, o.lat));
  const parts = PARTS.map(name => {
    const here = cc => partOf(cc) === name;
    const news = stories.filter(s => here(s.place?.cc));
    const wide = news.filter(s => s.outlets.length > 1);
    return {
      name,
      rated: D.ratings.filter(r => here(r.cc)),
      stories: (wide.length ? wide : news).slice(0, 3),
      deadly: deaths.filter(x => here(x.e.cc)).slice(0, 2),
      fresh: soe.fresh.filter(e => here(e.cc)),
      over: soe.over.filter(e => here(e.cc)),
      warned: warnings.filter(w => here(w.cc)).slice(0, 2),
      odds: swing(D.markets.filter(m => m.ccs?.some(here))),
      quake: strongest({ events: D.events.filter(e => e.cat === "quake" && e.mag >= 5.5 && at(e) === name) }, now),
      net: wires(
        D.quiet.filter(q => at(q) === name),
        D.pops.filter(p => at(p) === name),
        D.regions.filter(r => at(r) === name),
      ),
    };
  });
  return { parts, elsewhere: stories.filter(s => !partOf(s.place?.cc) && s.outlets.length >= 4).slice(0, 3) };
}

/** What began, carried on and ended. News is new for 12 hours, and carries on while posts keep coming. */
export function flow(D, now) {
  const stories = [...D.stories].sort(byReach);
  const soe = emergencies(D, now);
  return {
    fresh: {
      soe: soe.fresh,
      quiet: D.quiet.filter(q => !q.known && now - q.since < DAY),
      warned: warned(D, now).filter(w => now - w.changed < DAY),
      stories: stories.filter(s => now - s.first < 12 * H).slice(0, 5),
    },
    going: stories.filter(s => now - s.first >= 12 * H && now - s.last < 6 * H).slice(0, 6),
    over: soe.over,
  };
}
export { strongest };
