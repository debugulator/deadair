// Builds site/data/deaths.json: deaths from organised violence in each region over the past 12 months.
// The source is the Uppsala Conflict Data Program's candidate events (https://ucdp.uu.se, CC BY 4.0). Run before each deploy.
import { get, rows, publish, direct, readData } from "./lib.mjs";
import { loadGeo, countryByName } from "../site/core/geo.js";
import { useAreas, areaAt, areaNamed } from "../site/core/areas.js";

const HOST = "https://ucdp.uu.se";
const DISPUTED = new Set(["PS", "EH", "XK", "TW"]); // places the source may list under another country

/** Which files to read: each year's longest running total, plus single months after it. */
export function pick(html) {
  const files = [...new Set(html.match(/\/downloads\/candidateged\/GEDEvent_v\d\d_[\d_]+\.csv/g) || [])].flatMap(
    path => {
      const total = path.match(/_v(\d\d)_0?1_\1_(\d\d)\.csv$/);
      const month = path.match(/_v(\d\d)_0_(\d\d?)\.csv$/);
      const m = total || month;
      return m && +m[2] >= 1 && +m[2] <= 12 ? [{ path, year: 2000 + +m[1], month: +m[2], total: !!total }] : [];
    },
  );
  const years = [...new Set(files.map(f => f.year))];
  const keep = [];
  for (const y of years) {
    const mine = files.filter(f => f.year === y);
    const t = mine.filter(f => f.total).sort((a, b) => b.month - a.month)[0];
    if (t) keep.push(t);
    keep.push(...mine.filter(f => !f.total && f.month > (t?.month || 0)));
  }
  const newest = keep.reduce((a, b) => (a && a.year * 12 + a.month > b.year * 12 + b.month ? a : b), null);
  if (!newest) return { files: [], newest };
  // The page may no longer list last year, but its file stays put. It fills in the months before this January.
  if (newest.month < 12 && !keep.some(f => f.year === newest.year - 1)) {
    const y = newest.year - 2001;
    keep.push({
      path: `/downloads/candidateged/GEDEvent_v${y}_01_${y}_12.csv`,
      year: 2000 + y,
      month: 12,
      total: true,
      optional: true,
    });
  }
  return { files: keep, newest };
}

const land = name => countryByName(name.replace(/\s*\(.*$/, "").trim())?.cc || null;
/** The point decides first, because the source files places like Gaza under the state that controls them. Its region name settles points on a border or offshore. */
function region(e, cc, lon, lat) {
  const spot = Number.isFinite(lon) && Number.isFinite(lat);
  const inside = spot && areaAt(lon, lat, { reach: 0 });
  if (inside && (inside.cc === cc || inside.note || DISPUTED.has(inside.cc))) return inside;
  const named =
    cc &&
    e.adm_1 &&
    areaNamed(cc, e.adm_1.replace(/\s+(governorate|province|state|region|oblast|department|district)$/i, ""));
  return named || (spot && (areaAt(lon, lat, { reach: 40, cc }) || inside)) || null;
}
/** Add up deaths per region. Events only known to a country or a stretch of it are counted, but not placed. */
export function tally(events, newest) {
  const end = Date.UTC(newest.year, newest.month, 1);
  const start = Date.UTC(newest.year - 1, newest.month, 1);
  const seen = new Set();
  const regions = {};
  const unplaced = {};
  let first = Infinity;
  for (const e of events) {
    const t = Date.parse(e.date_end.slice(0, 10));
    const n = Math.max(0, Math.round(+e.best) || 0);
    const lon = +e.longitude;
    const lat = +e.latitude;
    if (!(t >= start && t < end) || seen.has(e.id)) continue;
    seen.add(e.id);
    first = Math.min(first, t);
    const cc = land(e.country);
    const a = +e.where_prec >= 1 && +e.where_prec <= 4 ? region(e, cc, lon, lat) : null;
    if (!a) {
      if (cc) {
        const u = (unplaced[cc] ??= [0, 0]);
        u[0] += n;
        u[1]++;
      }
      continue;
    }
    const r = (regions[a.id] ??= { n: 0, events: 0, sides: {} });
    const who = [e.side_a, e.side_b].map(s => s.trim().slice(0, 80)).join(" and ");
    r.n += n;
    r.events++;
    r.sides[who] = (r.sides[who] || 0) + n;
  }
  const month = t => new Date(t).toISOString().slice(0, 7);
  return {
    from: month(first),
    to: month(end - 1),
    unplaced,
    regions: Object.fromEntries(
      Object.entries(regions)
        .filter(([, r]) => r.events)
        .map(([id, r]) => [
          id,
          [
            r.n,
            r.events,
            Object.entries(r.sides)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2)
              .map(x => x[0]),
          ],
        ]),
    ),
  };
}
/** Refuse anything that looks broken, so a bad download can't replace good data. */
export function check(d) {
  const ids = Object.entries(d?.regions || {});
  const sound =
    /^\d{4}-\d\d$/.test(d?.from) &&
    /^\d{4}-\d\d$/.test(d?.to) &&
    ids.length > 200 &&
    ids.every(
      ([id, v]) =>
        /^[A-Z0-9]{3}[-+]\d+\??$/.test(id) &&
        Array.isArray(v) &&
        Number.isInteger(v[0]) &&
        v[0] >= 0 &&
        Number.isInteger(v[1]) &&
        Array.isArray(v[2]) &&
        v[2].every(s => typeof s === "string" && s.length < 200),
    );
  if (!sound) throw new Error("the conflict data doesn't look right");
  return d;
}

/** Country names and borders, read from disk instead of the network. */
async function places() {
  const real = globalThis.fetch;
  globalThis.fetch = async u => Response.json(readData(String(u).replace("data/", "")));
  try {
    await loadGeo();
    useAreas(readData("areas.json"));
  } finally {
    globalThis.fetch = real;
  }
}
async function build() {
  await places();
  const { files, newest } = pick(await get(HOST + "/downloads/"));
  if (!newest) throw new Error("no data files listed");
  const events = [];
  for (const f of files) for (const e of rows(await get(HOST + f.path, { optional: f.optional }))) events.push(e);
  // The largest single entries, so an odd total can be traced from the deploy log.
  const big = [...new Map(events.map(e => [e.id, e])).values()]
    .sort((a, b) => b.best - a.best)
    .slice(0, 25)
    .map(
      e =>
        `${e.best} ${e.country} / ${e.adm_1 || "no region"} / ${e.where_coordinates || ""} precision ${e.where_prec} (${e.latitude}, ${e.longitude}) ${e.date_start.slice(0, 10)} to ${e.date_end.slice(0, 10)}`,
    );
  console.log(`${events.length} events from ${files.length} files. Largest:\n  ${big.join("\n  ")}`);
  return tally(events, newest);
}
if (direct(import.meta.url)) {
  const d = await publish("deaths.json", build, check);
  const l = Object.entries(d?.regions || {}).sort((a, b) => b[1][0] - a[1][0]);
  const sum = o => Object.values(o).reduce((n, x) => n + x[0], 0);
  if (d)
    console.log(
      `${d.from} to ${d.to}: ${sum(d.regions)} deaths in ${l.length} regions, ${sum(d.unplaced)} not placed. Highest: ${l
        .slice(0, 15)
        .map(([id, v]) => `${id} ${v[0]}`)
        .join(", ")}. Not placed: ${Object.entries(d.unplaced)
        .sort((a, b) => b[1][0] - a[1][0])
        .slice(0, 8)
        .map(([cc, v]) => `${cc} ${v[0]}`)
        .join(", ")}`,
    );
}
