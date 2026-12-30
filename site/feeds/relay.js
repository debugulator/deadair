// Extra sources through the relay: ones that refuse to talk to a web page. Everything here is optional. With no relay, or one that's down, the rest of the site carries on as it is.
import { RELAY, WIRES } from "../config.js";
import { getJSON } from "./http.js";
import { warning, mean, spot, list, ends } from "./official.js";
import { ctry, placeIn } from "../core/geo.js";
import { cut, report, foreign } from "../core/text.js";

const HOUR = 36e5;
const words = (x, max) => (typeof x === "string" ? cut(x.replace(/\s+/g, " ").trim(), max) : "");
const ask = group => getJSON(`${RELAY}/v1/${group}`, 20000);
/** The relay's copies as [source, items], skipping anything that isn't shaped right. */
const copies = d =>
  Object.entries(d?.sources || {}).flatMap(([id, s]) => (Array.isArray(s?.items) ? [[id, s.items, +s.at || 0]] : []));

export function relayNews(d, now = Date.now()) {
  return copies(d).flatMap(([id, items]) => {
    if (!Object.hasOwn(WIRES, id)) return [];
    const [home, outlet, host, local] = WIRES[id];
    return items.flatMap(x => {
      const text = words(x?.t, 280);
      const time = +x?.d;
      if (text.length < 15 || foreign(text) || !(now - time < 7 * 24 * HOUR) || time > now + 3e5) return [];
      if (!URL.canParse(x.u) || !new URL(x.u).href.startsWith(`https://${host}/`)) return [];
      return [
        report({
          text,
          url: x.u,
          outlet,
          time: Math.min(time, now),
          live: true,
          home,
          local,
          ...(x.day && { dayOnly: true }),
        }),
      ];
    });
  });
}

const CAT = { flood: "flood", "rain and flood": "flood", "forest fire": "fire" };
/** The middle of the areas a warning names. Many have names like "Gipuzkoa coast", so a region mentioned inside one counts too. */
function middleOf(cc, areas) {
  const exact = spot(cc, areas);
  if (!exact.rough) return exact;
  const at = areas.map(a => placeIn(cc, a)?.place).filter(Boolean);
  return at.length ? mean(at) : exact;
}
/** Orange and red warnings, as map events. Sources whose copy is too old are left out by the relay. */
export function relayWarnings(d, now = Date.now()) {
  return copies(d).flatMap(([cc, items]) => {
    const land = ctry.get(cc)?.name;
    if (!land) return [];
    return items.flatMap(w => {
      const areas = (Array.isArray(w?.areas) ? w.areas : []).map(a => words(a, 80)).filter(Boolean);
      const kind = words(w?.k, 30);
      const until = +w?.until;
      if (cc === "GB" && kind === "flood") return []; // read directly from the Environment Agency, in more detail
      if (!kind || !(until > now) || !(w.sev === 2 || w.sev === 3)) return [];
      return [
        warning({
          id: `ma:${cc}:${w.sev}:${kind}`,
          src: "MeteoAlarm",
          cat: CAT[kind] || "weather",
          sev: w.sev,
          title: `${w.sev === 3 ? "Red" : "Orange"} ${kind} warning`,
          place: `${areas.length ? list(areas) : land}, ${land}`,
          ...middleOf(cc, areas),
          cc,
          time: +w.from || now,
          url: "https://meteoalarm.org",
          facts: [
            ["Level", w.sev === 3 ? "Red, the highest" : "Orange, the second highest"],
            ["Where", list(areas, 12)],
            ends(until),
          ],
        }),
      ];
    });
  });
}
export function relayTsunamis(d, now = Date.now()) {
  return copies(d).flatMap(([id, items]) =>
    items.flatMap(t => {
      const [lat, lon, time] = [+t?.lat, +t?.lon, +t?.d];
      const level = ["Warning", "Advisory", "Watch"].find(x => x === t?.level);
      if (!level || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || !(now - time < 24 * HOUR)) return [];
      return [
        {
          id: `ts:${id}:${time}`,
          src: "US Tsunami Warning Centers",
          cat: "weather", // filed with the other official warnings, so it never disappears into the earthquake that caused it
          warning: true,
          sev: level === "Warning" ? 3 : 2,
          title: `Tsunami ${level.toLowerCase()}`,
          place: words(t.place, 120),
          lat,
          lon,
          time: Math.min(time, now),
          url: "https://www.tsunami.gov",
          facts: [["Level", level]],
        },
      ];
    }),
  );
}

/** Ask for everything the relay has. Each part that arrives is handed over, even when another fails. */
export async function relay({ onNews, onEvents }) {
  const parts = await Promise.allSettled([
    ask("news").then(d => onNews(relayNews(d))),
    ask("warnings").then(d =>
      onEvents(
        "meteoalarm",
        relayWarnings(d),
        copies(d).map(([cc]) => cc),
      ),
    ),
    ask("tsunami").then(d => onEvents("tsunami", relayTsunamis(d))),
  ]);
  const bad = parts.filter(p => p.status === "rejected");
  if (bad.length) throw new Error(`${bad.length} of ${parts.length} parts ${bad[0].reason.message}`);
}
