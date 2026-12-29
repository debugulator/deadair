// Joins the event feeds into one list without repeats.
import { ccAt, km } from "../core/geo.js";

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
          Math.abs(o.time - e.time) < t &&
          km(o, e) < d,
      );
    if (twin) {
      twin.sev = Math.max(twin.sev, e.sev);
      twin.track ||= e.track;
      twin.also = [...(twin.also || []), [e.src, e.url]];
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
