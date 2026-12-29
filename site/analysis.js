// Turns the raw feeds into ratings and a short briefing. Plain rules, no AI, so every point can be explained.
import { ctry } from "./geo.js";
import { SEV } from "./config.js";

const H = 36e5, DAY = 24 * H;
export const LEVELS = [{ min: 60, sev: 3 }, { min: 35, sev: 2 }, { min: 15, sev: 1 }].map(l => ({ ...l, ...SEV[l.sev] }));
export const level = score => LEVELS.find(l => score >= l.min) || { min: 0, sev: 0, name: "Low", color: "#5b6f92" };
const cap = (n, max) => Math.min(max, n), days = t => Math.max(.25, (t - Date.now()) / DAY);

/** A chance over any period, restated as the chance over the next 30 days, so short and long bets compare fairly. */
export const monthly = m => 1 - (1 - Math.min(.995, m.p)) ** (30 / Math.min(365, Math.max(10, days(m.end))));

const MAX = { conflict: 60, disaster: 30, internet: 20, markets: 15, health: 8 };
const LABEL = { conflict: "Conflict", disaster: "Disasters and accidents", internet: "Internet disruption", markets: "Prediction markets", health: "Disease" };

/** Points per country at a moment in time. Set trend to leave out feeds whose history is incomplete. */
function tally({ events, quiet, wars, markets }, now, trend) {
  const out = new Map(), add = (cc, part, pts, why) => {
    if (!cc || !ctry.has(cc) || pts <= 0) return;
    const c = out.get(cc) || out.set(cc, { cc, raw: {}, why: {} }).get(cc);
    c.raw[part] = (c.raw[part] || 0) + pts; (c.why[part] ??= []).push({ pts, why });
  };
  for (const [cc, w] of Object.entries(wars)) add(cc, "conflict", w.tier === 1 ? 36 : 20, w.tier === 1 ? "At war: 10,000 or more deaths this year or last" : "Armed conflict: 1,000 or more deaths this year or last");
  for (const e of events) {
    if (e.items && (e.cat === "conflict" || e.cat === "incident")) {
      const seen = e.items.filter(i => i.time <= now && now - i.time < 3 * DAY && !(trend && i.live)); if (!seen.length) continue;
      const war = e.cat === "conflict"; let pts = 0;
      for (const i of seen) pts += ((war ? 2.5 : 1.5) + 2 * Math.log2(1 + (i.deaths || 0))) * Math.exp(-(now - i.time) / (2 * DAY));
      const n = seen.length; add(e.cc, war ? "conflict" : "disaster", cap(pts, war ? 27 : 15), `${n} ${war ? "conflict" : "accident"} report${n === 1 ? "" : "s"}${e.rough ? "" : " from " + e.place.split(",")[0]}`);
      continue;
    }
    const begun = e.began ?? e.time; if (begun > now || !e.ongoing && now - e.time > 3 * DAY) continue;
    if (trend && e.src.startsWith("US National")) continue;   // expired warnings leave the feed, so any warning would look like a rise
    if (e.cat === "health") { add(e.cc, "health", e.sev === 2 ? 6 : 2, e.title); continue; }
    if (e.sev < 2 && e.cat === "quake" && e.mag < 5) continue;
    add(e.cc, "disaster", e.src.startsWith("US National") ? (e.sev === 3 ? 8 : 2) : { 1: e.cat === "fire" ? .3 : 1, 2: e.cat === "drought" ? 4 : 9, 3: 22 }[e.sev], e.title);
  }
  for (const q of quiet) if (!q.known && q.since <= now) add(q.cc, "internet", q.score * 6, `${q.name.split(",")[0]} went quiet`);
  for (const m of markets) if (m.dir && m.ccs?.length) {
    const p = trend ? Math.min(.99, Math.max(.001, m.p - (m.day || 0) * (now < Date.now() - 12 * H ? 1 : 0))) : m.p, at = { ...m, p: m.dir > 0 ? p : 1 - p };
    if (m.dir < 0 && !m.holds) continue;   // "will there be a ceasefire" says little about danger; "will it hold" does
    for (const cc of m.ccs) add(cc, "markets", monthly(at) * 14, m.title);
  }
  for (const c of out.values()) {
    c.parts = Object.keys(MAX).filter(k => c.raw[k]).map(k => ({ key: k, name: LABEL[k], pts: Math.round(cap(c.raw[k], MAX[k])), max: MAX[k], why: c.why[k].sort((a, b) => b.pts - a.pts).slice(0, 3).map(w => w.why) })).filter(p => p.pts > 0);
    c.score = cap(c.parts.reduce((n, p) => n + p.pts, 0), 100);
  }
  return out;
}

/** Ratings for every country, highest first. change compares like with like: now against 24 hours ago. */
export function rate(data, now = Date.now()) {
  const today = tally(data, now), a = tally(data, now, true), b = tally(data, now - DAY, true);
  return [...today.values()].map(c => ({ ...c, name: ctry.get(c.cc).name, lon: ctry.get(c.cc).lon, lat: ctry.get(c.cc).lat, level: level(c.score), change: (a.get(c.cc)?.score || 0) - (b.get(c.cc)?.score || 0) }))
    .filter(c => c.score > 0).sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
}

/** Finish a phrase with a full stop, unless it already ends in one of its own. */
export const end = s => /[.?!…]$/.test(s) ? s : s + ".";
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const pct = p => p < .01 ? "under 1%" : p > .99 ? "over 99%" : Math.round(p * 100) + "%";
export { pct };
/** The points a person would want first, each with something to open. */
export function brief({ ratings, events, quiet, markets }, now = Date.now()) {
  const out = [], say = (text, go) => out.push({ text, go });
  const severe = ratings.filter(r => r.level.sev === 3), up = ratings.filter(r => r.change >= 8 && r.level.sev > 0).sort((a, b) => b.change - a.change);
  if (up[0]) say(`${up[0].name} is rising fastest, up ${up[0].change} points in a day to ${up[0].score}. ${end(up[0].parts.flatMap(p => p.why).find(w => !/^(At war|Armed conflict):/.test(w)) || up[0].parts[0].why[0])}`, { cc: up[0].cc });
  if (severe.length) say(`${severe.length === 1 ? "One country is" : severe.length + " countries are"} rated severe: ${list(severe.slice(0, 5).map(r => r.name).concat(severe.length > 5 ? [`${severe.length - 5} more`] : []))}.`, { cc: severe[0].cc });
  const worst = events.filter(e => e.items).flatMap(e => e.items.map(i => ({ i, e }))).filter(({ i }) => now - i.time < 2 * DAY && i.deaths >= 5).sort((a, b) => b.i.deaths - a.i.deaths)[0];
  if (worst) say(`Deadliest report in two days: ${worst.i.text.length > 150 ? worst.i.text.slice(0, 149).replace(/\s+\S*$/, "") + "…" : worst.i.text}`, { id: worst.e.id });
  const quake = events.filter(e => e.cat === "quake" && e.mag && now - e.time < DAY).sort((a, b) => b.mag - a.mag)[0], storms = events.filter(e => e.cat === "storm" && e.ongoing);
  if (quake) say(`Strongest earthquake today: magnitude ${quake.mag.toFixed(1)}, ${quake.place}.`, { id: quake.id });
  if (storms.length) say(`${storms.length === 1 ? "One tropical storm is" : storms.length + " tropical storms are"} active: ${list(storms.slice(0, 3).map(s => s.title.replace(/^Tropical Cyclone /i, "")))}.`, { id: storms[0].id });
  const q = quiet.filter(x => !x.known), odd = q.find(x => !x.causes.length);
  if (q.length) say(`${q.length === 1 ? "One place has" : q.length + " places have"} gone quiet online.${odd ? ` ${odd.name} has no reported cause.` : ""}`, { id: (odd || q[0]).id });
  const move = markets.filter(m => Math.abs(m.day) >= .03).sort((a, b) => Math.abs(b.day) * Math.log(b.vol) - Math.abs(a.day) * Math.log(a.vol))[0];
  if (move) say(`Biggest market move: “${move.title}” is ${move.day > 0 ? "up" : "down"} ${Math.round(Math.abs(move.day) * 100)} points in a day to ${pct(move.p)}.`, { tab: "markets" });
  return out;
}

/** Reports logged per day for the last seven days, oldest first. Uses only the daily log, whose coverage is steady. */
export function perDay(reports, now = Date.now()) {
  const today = Math.floor(now / DAY), seen = new Set(), out = Array.from({ length: 7 }, (_, i) => ({ day: (today - 6 + i) * DAY, conflict: 0, incident: 0 }));
  for (const r of reports) { const i = Math.floor(r.time / DAY) - today + 6; if (i < 0 || i > 6 || seen.has(r.text)) continue; seen.add(r.text); if (r.kind in out[i]) out[i][r.kind]++; }
  return out;
}
