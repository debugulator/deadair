// Data the deploy prepared in advance, served from this site: regional borders, conflict deaths and the Project 2025 trackers.
import { D, emit } from "../core/state.js";
import { loadAreas, areas } from "../core/areas.js";

const read = async name => {
  const r = await fetch(`data/${name}.json`);
  if (!r.ok) throw new Error(r.status === 404 ? "not published yet" : "answered with error " + r.status);
  return r.json();
};
/** Conflict deaths per region, with anything malformed left out. */
export function cleanDeaths(d) {
  if (!/^\d{4}-\d\d$/.test(d?.from) || !/^\d{4}-\d\d$/.test(d?.to)) return null;
  const pair = v => Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]);
  return {
    from: d.from,
    to: d.to,
    unplaced: Object.fromEntries(Object.entries(d.unplaced || {}).filter(([k, v]) => /^[A-Z]{2}$/.test(k) && pair(v))),
    regions: Object.fromEntries(
      Object.entries(d.regions || {})
        .filter(([, v]) => pair(v))
        .map(([k, v]) => [k, [v[0], v[1], (Array.isArray(v[2]) ? v[2] : []).map(s => String(s).slice(0, 200))]]),
    ),
  };
}
/** The trackers' list, with anything malformed left out. */
export function cleanBlueprint(d) {
  const goals = (Array.isArray(d?.goals) ? d.goals : [])
    .filter(
      g =>
        Array.isArray(g) &&
        g.length === 7 &&
        [0, 1, 2].includes(g[3]) &&
        Array.isArray(g[5]) &&
        g[5].every(i => d.subjects?.[i]),
    )
    .map(g => [
      String(g[0]),
      String(g[1]),
      String(g[2]),
      g[3],
      /^\d{4}-\d\d-\d\d$/.test(g[4]) ? g[4] : "",
      g[5],
      g[6] ? 1 : 0,
    ]);
  if (!goals.length || !/^\d{4}-\d\d-\d\d$/.test(d.updated)) return null;
  const a = (Array.isArray(d.second?.agencies) ? d.second.agencies : [])
    .filter(x => Array.isArray(x) && x.slice(1, 5).every(Number.isFinite))
    .map(x => [String(x[0]), ...x.slice(1, 5)]);
  return {
    updated: d.updated,
    subjects: d.subjects.map(String),
    goals,
    second: a.length
      ? {
          updated: String(d.second.updated),
          stated:
            Array.isArray(d.second.stated) && d.second.stated.length === 2 && d.second.stated.every(Number.isInteger)
              ? d.second.stated
              : null,
          agencies: a,
        }
      : null,
  };
}
export const blueprint = async () => {
  const d = cleanBlueprint(await read("blueprint"));
  if (!d) throw new Error("the data doesn't look right");
  return d;
};

/** Travel warning levels from the US and Canada, with anything malformed left out. */
export function cleanTravel(d) {
  const fit = (p, ok) =>
    p && /^\d{4}-\d\d-\d\d$/.test(p.made)
      ? {
          made: p.made,
          list: Object.fromEntries(
            Object.entries(p.list || {}).filter(([k, v]) => /^[A-Z]{2}$/.test(k) && Array.isArray(v) && ok(v)),
          ),
        }
      : null;
  return {
    us: fit(d?.us, v => [1, 2, 3, 4].includes(v[0]) && typeof v[2] === "string"),
    ca: fit(d?.ca, v => [0, 1, 2, 3].includes(v[0]) && typeof v[3] === "string"),
  };
}
export const travel = async () => {
  const d = cleanTravel(await read("travel"));
  if (!d.us && !d.ca) throw new Error("the data doesn't look right");
  return d;
};

let busy = null;
/** Borders and deaths, fetched the first time somebody wants regions. */
export function loadRegional() {
  if (areas && D.deaths) return Promise.resolve();
  return (busy ??= Promise.all([
    loadAreas(),
    D.deaths ||
      read("deaths").then(
        d => {
          D.deaths = cleanDeaths(d);
        },
        e => console.debug("deaths", e),
      ),
  ])
    .then(() => {
      emit("data");
    })
    .finally(() => {
      busy = null;
    }));
}
