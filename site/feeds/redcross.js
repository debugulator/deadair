// Emergencies that Red Cross and Red Crescent societies are responding to. Many are too small to reach international news.
// The feed also carries the names and phone numbers of staff. Nothing reads or keeps those.
import { DAY } from "../core/time.js";
import { ctry, findPlace, placeIn } from "../core/geo.js";
import { getJSON } from "./http.js";

// What the societies call each kind, as [category, name]. Kinds that aren't here, such as unrest and displacement, have no place on the map yet.
const KIND = {
  Flood: ["flood", "Flooding"],
  "Pluvial/Flash Flood": ["flood", "Flash flooding"],
  Landslide: ["flood", "Landslide"],
  Earthquake: ["quake", "Earthquake"],
  Cyclone: ["storm", "Tropical storm"],
  "Storm Surge": ["storm", "Storm"],
  Drought: ["drought", "Drought"],
  "Food Insecurity": ["drought", "Hunger"],
  Epidemic: ["health", "Disease outbreak"],
  "Volcanic Eruption": ["volcano", "Volcanic eruption"],
  "Cold Wave": ["weather", "Cold wave"],
  "Heat Wave": ["weather", "Heat wave"],
  "Transport Accident": ["incident", "Transport accident"],
  "Chemical Emergency": ["incident", "Chemical emergency"],
};
const OTHER = [
  [/dengue|cholera|measles|ebola|mpox|outbreak|epidemic/i, ["health", "Disease outbreak"]],
  [/storm|wind|tornado|hail/i, ["storm", "Storm"]],
  [/explosion/i, ["incident", "Explosion"]],
  [/collapse/i, ["incident", "Collapse"]],
  [/\b(?:fires?|incendi\w*)\b/i, ["incident", "Fire"]],
];
// Plans and preparations. Money is set aside, but nothing has happened yet.
const PLAN =
  /\bs?EAP\b|early action|anticipat|imminent|inminente|readiness|prepared|assessment|\bseason\b|\bdrill|elections?\b/i;

/** "TZA: Flood - 12-2026 - Kagera Kyerwa Flood response" is named by a form. Keep the part a person wrote. */
const own = s =>
  s
    .replace(/^[A-Z]{3,4}: .*? - \d\d-\d{4} - /, "")
    .replace(/\s+/g, " ")
    .trim();
function sort(type, name) {
  if (type === "Fire")
    return /wild|forest|bush|vegetation|forestal/i.test(name) ? ["fire", "Wildfire"] : ["incident", "Fire"];
  return KIND[type] || (type === "Other" ? OTHER.find(([re]) => re.test(name))?.[1] : null);
}
/** The highest figure that any of an emergency's reports gives, from the society, the government or others. */
const most = (reports, what) =>
  Math.max(
    0,
    ...reports
      .flatMap(r => ["", "gov_", "other_"].map(by => r?.[by + "num_" + what]))
      .filter(n => Number.isInteger(n) && n > 0 && n < 1e8),
  );

export function parseEmergencies(d, now = Date.now()) {
  const by = new Map();
  for (const e of Array.isArray(d?.results) ? d.results : []) {
    const time = Date.parse(e?.disaster_start_date);
    const cc = e?.countries?.length === 1 && e.countries[0].iso;
    if (typeof e?.name !== "string" || PLAN.test(e.name) || !ctry.has(cc) || !(now - time < 30 * DAY) || time > now)
      continue;
    const name = own(e.name);
    const [cat, word] = sort(e.dtype?.name, name) || [];
    if (!cat) continue;
    const land = ctry.get(cc);
    const at = findPlace(name);
    const place =
      placeIn(cc, name)?.place ||
      (at?.cc === cc && !at.rough ? at : { name: land.name, lon: land.lon, lat: land.lat, rough: true });
    const reports = Array.isArray(e.field_reports) ? e.field_reports : [];
    const n = Object.fromEntries(
      ["dead", "injured", "missing", "affected", "displaced"].map(k => [k, most(reports, k)]),
    );
    const last = by.get([cc, cat, place.name].join());
    if (last && Math.abs(last.time - time) < 7 * DAY && last.n.dead >= n.dead) continue; // two societies' reports on one disaster
    const says = (k, label) => n[k] && [label, n[k].toLocaleString("en")];
    by.set([cc, cat, place.name].join(), {
      n,
      time,
      event: {
        id: "ifrc:" + e.id,
        src: "Red Cross and Red Crescent",
        cat,
        sev: n.dead >= 40 || e.ifrc_severity_level === 2 ? 3 : n.dead >= 10 || e.ifrc_severity_level === 1 ? 2 : 1,
        title: `${word} in ${place.name.split(",")[0]}${n.dead ? `, ${n.dead.toLocaleString("en")} death${n.dead === 1 ? "" : "s"}` : ""}`,
        place: place.name,
        lon: place.lon,
        lat: place.lat,
        rough: place.rough,
        cc,
        time,
        dayOnly: true,
        url: "https://go.ifrc.org/emergencies/" + encodeURIComponent(e.id),
        facts: [
          says("dead", "Deaths"),
          says("injured", "Injured"),
          says("missing", "Missing"),
          says("affected", "People affected"),
          says("displaced", "Forced from home"),
        ].filter(Boolean),
      },
    });
  }
  return [...by.values()].map(x => x.event);
}
export async function redCross() {
  const since = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
  return parseEmergencies(
    await getJSON(
      `https://goadmin.ifrc.org/api/v2/event/?limit=60&ordering=-disaster_start_date&disaster_start_date__gte=${since}T00:00:00Z`,
    ),
  );
}
