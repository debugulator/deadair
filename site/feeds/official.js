// Shared by every feed of official warnings: how they're grouped, placed and worded.
import { ctry, regionPoint } from "../core/geo.js";

export const ends = t => ["Ends", t ? new Date(t).toUTCString().slice(5, 22) + " UTC" : "Not given"];
export const LEVEL = { 2: "Orange", 3: "Red" };
export const mean = l =>
  l.reduce((a, p) => ({ lon: a.lon + p.lon / l.length, lat: a.lat + p.lat / l.length }), { lon: 0, lat: 0 });
/** The middle of the named regions, or of the country when none is known. */
export function spot(cc, names) {
  const at = names.map(n => regionPoint(cc, n)).filter(Boolean);
  return at.length ? mean(at) : { lon: ctry.get(cc)?.lon, lat: ctry.get(cc)?.lat, rough: true };
}
/** Many small districts under one warning become one entry, so a storm doesn't cover the map in markers. */
export const groups = (list, key) => {
  const m = new Map();
  for (const x of list) (m.get(key(x)) || m.set(key(x), []).get(key(x))).push(x);
  return [...m];
};
export const list = (l, most = 4) =>
  l.slice(0, most).join(", ") + (l.length > most ? ` and ${l.length - most} more` : "");
/** What a warning is for, in English, from the first pattern that fits. */
export const kind = (table, s) => table.find(([re]) => re.test(s))?.[1] || "severe weather";
export const warning = o => ({
  cat: "weather",
  warning: true,
  facts: [],
  ...o,
  time: Math.min(Date.now(), o.time || Date.now()),
});
