// Puts separate signs of an internet outage together, and says which places have gone quiet.
import { km, ccAt } from "../core/geo.js";

// Too big for "somewhere in the country" to explain one city.
const WIDE = new Set(["US", "RU", "CA", "CN", "BR", "AU", "IN"]);
/* ---------- Quiet spots: places going silent, and what might explain it ---------- */
export function quietSpots({ drops = [], pops = [], regions = [] }, events, outages = [], now = Date.now()) {
  const sig = [
    ...drops.map(d => ({ ...d, kind: "internet", weight: d.weak ? 0.5 : d.drop > 0.5 ? 2 : 1 })),
    ...pops
      .filter(p => p.state === "down" && now - p.since < 432e5)
      .map(p => ({
        id: p.id,
        cc: p.cc,
        name: p.name,
        lon: p.lon,
        lat: p.lat,
        since: p.since,
        says: `Cloudflare's ${p.code} location went offline`,
        kind: "cdn",
        weight: 0.6,
        url: "https://www.cloudflarestatus.com",
      })),
    ...regions
      .filter(r => r.state === "down")
      .map(r => ({
        id: r.id,
        name: r.name,
        lon: r.lon,
        lat: r.lat,
        since: r.since,
        known: r.known,
        says: `${r.net}'s ${r.name} region isn't answering you`,
        kind: "cloud",
        weight: 1,
      })),
  ];
  const spots = [];
  for (const s of sig.sort((a, b) => b.weight - a.weight)) {
    s.cc ??= ccAt(s.lon, s.lat);
    // One place, one spot: join signals that are close together, or that a country-wide drop already covers.
    const near = spots.find(
      q =>
        !!q.known === !!s.known &&
        (km(q, s) < 250 || (q.cc && q.cc === s.cc && (s.whole || q.signals.some(x => x.whole)))),
    );
    if (near) {
      near.signals.push(s);
      near.since = Math.min(near.since, s.since);
      if (s.whole) Object.assign(near, { name: s.name, lon: s.lon, lat: s.lat });
    } else
      spots.push({
        id: "quiet:" + s.id,
        name: s.name,
        cc: s.cc,
        lon: s.lon,
        lat: s.lat,
        since: s.since,
        known: s.known,
        signals: [s],
      });
  }
  for (const q of spots) {
    q.score = q.signals.reduce((n, s) => n + s.weight, 0);
    q.kinds = new Set(q.signals.map(s => s.kind)).size;
    // Something nearby that happened up to two days before the drop, or since.
    q.causes = q.known
      ? []
      : [...outages, ...events]
          .filter(
            e =>
              (e.ongoing || e.time > q.since - 1728e5) &&
              e.cat !== "health" &&
              e.cat !== "drought" &&
              (e.cat !== "incident" ||
                /explo|blast|collaps|fire|sabotage|state of emergency|substation|power/i.test(e.title)),
          ) // a bus crash doesn't take a city offline
          .map(e => ({ e, d: km(q, e) }))
          .filter(({ e, d }) =>
            e.cat === "quake"
              ? d < (e.mag >= 7 ? 600 : e.mag >= 6 ? 300 : e.mag >= 5 ? 120 : 0)
              : e.cat === "fire"
                ? d < 60
                : q.signals.some(s => s.whole) || (e.rough && e.cat === "outage" && !WIDE.has(e.cc))
                  ? e.cc === q.cc
                  : !e.rough && d < 250,
          )
          .sort((a, b) => (b.e.cat === "outage") - (a.e.cat === "outage") || b.e.sev - a.e.sev || a.d - b.d)
          .slice(0, 4);
  }
  return spots.sort((a, b) => !!a.known - !!b.known || b.kinds - a.kinds || b.score - a.score || b.since - a.since);
}
