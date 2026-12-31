// Joins the event feeds into one list without repeats.
import { ccAt, km } from "../core/geo.js";

const DAY = 864e5;
const SLIDE = /avalanche|landslide|mudslide|rockslide/i;
/** The Red Cross gives a day and often only a country, so what it reports is matched to an agency's event more loosely. */
const loosely = (e, o) =>
  e.dayOnly &&
  !o.warning &&
  o.cc === e.cc &&
  e.time > (o.began ?? o.time) - 2 * DAY &&
  e.time < o.time + 2 * DAY &&
  (e.rough || o.rough || km(o, e) < 300);
/** Merge feeds, dropping the same event reported by a second agency. Earlier feeds win. */
export function mergeEvents(lists) {
  const out = [];
  for (const e of lists.flat()) {
    // Feeds can send anything. Skip what can't be a real place or time, and keep text to a sensible length.
    if (!(Math.abs(e.lon) <= 180 && Math.abs(e.lat) <= 90 && e.time > 0)) continue;
    e.title = String(e.title || "Untitled").slice(0, 300);
    e.place = String(e.place || "").slice(0, 200);
    const [d, t] = {
      quake: [120, 3e5],
      storm: [400, 3 * 864e5],
      volcano: [30, 60 * 864e5],
      fire: [15, 10 * 864e5],
      flood: [40, 10 * 864e5],
    }[e.cat] || [0, 0];
    const twin =
      d &&
      !e.items &&
      !e.declared &&
      out.find(
        o =>
          o.cat === e.cat &&
          !o.items &&
          !o.declared &&
          o.src !== e.src &&
          (loosely(e, o) || (Math.abs(o.time - e.time) < t && km(o, e) < d)),
      );
    if (twin) {
      twin.sev = Math.max(twin.sev, e.sev);
      twin.track ||= e.track;
      twin.also = [...(twin.also || []), [e.src, e.url]];
      if (e.dayOnly) twin.facts = [...(twin.facts || []), ...e.facts]; // what the Red Cross knows and agencies don't: deaths and people affected
      continue;
    }
    if (e.cc === undefined) e.cc = ccAt(e.lon, e.lat);
    // Headlines about a disaster an agency already lists belong with that entry.
    const same =
      e.items &&
      e.cat !== "conflict" &&
      e.cat !== "incident" &&
      out
        .filter(
          o =>
            o.cat === e.cat &&
            SLIDE.test(o.title) === SLIDE.test(e.title) && // an avalanche isn't part of a flood somewhere else in the country
            !o.items &&
            !o.declared &&
            Math.abs(o.time - e.time) < 2 * 864e5 &&
            (o.cc === e.cc || km(o, e) < 600),
        )
        .sort((a, b) => b.sev - a.sev || (b.mag || 0) - (a.mag || 0))[0];
    if (same) {
      same.news = [...(same.news || []), ...e.items];
      continue;
    }
    out.push({ ...e });
  }
  return out;
}
