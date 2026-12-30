// States and provinces: their borders, names and which one a point is in. Loaded only when somebody asks for them.
import { km, norm } from "./geo.js";

export let areas = null; // null until loaded
const byId = new Map();
const byNumber = new Map();
const byCountry = new Map();
const found = new Map();
let loading = null;

// A few specks, such as districts of Nauru, are too small to survive simplifying. They keep a name and a spot, but no outline.
/** Undo TopoJSON's packing: borders shared by two places are stored once, as small steps on a grid. */
function unpack(topo) {
  const {
    scale: [sx, sy],
    translate: [tx, ty],
  } = topo.transform;
  const lines = topo.arcs.map(arc => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
  });
  const ring = ids =>
    ids.flatMap((id, i) => {
      const line = id < 0 ? [...lines[~id]].reverse() : lines[id];
      return i ? line.slice(1) : line;
    });
  return topo.objects.areas.geometries.map(g => {
    const polygons = (g.type === "Polygon" ? [g.arcs] : g.arcs)
      .map(p => p.map(ring).filter(r => r.length > 3))
      .filter(p => p.length);
    const box = [180, 90, -180, -90];
    const p = g.properties;
    for (const [outer] of polygons)
      for (const [x, y] of outer) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    return {
      id: p.id,
      cc: p.cc,
      name: p.n,
      lon: p.x,
      lat: p.y,
      also: p.a ? p.a.split("|") : [],
      note: p.d || "",
      polygons,
      box,
    };
  });
}

export function useAreas(topo) {
  areas = unpack(topo);
  byId.clear();
  byNumber.clear();
  byCountry.clear();
  found.clear();
  for (const a of areas) {
    byId.set(a.id, a);
    byNumber.set(a.id.split("-").pop(), a);
    byCountry.has(a.cc) ? byCountry.get(a.cc).push(a) : byCountry.set(a.cc, [a]);
  }
  return areas;
}
/** Fetch the borders once. A failed try can be repeated. */
export function loadAreas() {
  return (loading ??= fetch("data/areas.json")
    .then(r => {
      if (!r.ok) throw new Error("regional borders can't be loaded");
      return r.json();
    })
    .then(useAreas)
    .catch(e => {
      loading = null;
      throw e;
    }));
}

export const area = id => byId.get(id) || null;
export const areaByNumber = n => byNumber.get(String(n)) || null;
export const areasIn = cc => byCountry.get(cc) || [];
/** True when a country has only this one region, so there is nothing to break down. */
export const alone = a => areasIn(a.cc).length < 2;
/** A region of this country by any of its names. */
export const areaNamed = (cc, name) => {
  const k = norm(name);
  return areasIn(cc).find(a => norm(a.name) === k) || areasIn(cc).find(a => a.also.includes(k)) || null;
};

function within(x, y, ring) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}
function search(lon, lat, reach, list) {
  const pad = reach / 111;
  const wide = pad / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  let best = null;
  let least = reach;
  for (const a of list) {
    const [w, s, e, n] = a.box;
    if (lon < w - wide || lon > e + wide || lat < s - pad || lat > n + pad) continue;
    if (a.polygons.some(([outer, ...holes]) => within(lon, lat, outer) && !holes.some(h => within(lon, lat, h))))
      return a;
    if (reach)
      for (const [outer] of a.polygons)
        for (const [x, y] of outer) {
          const d = km({ lon, lat }, { lon: x, lat: y });
          if (d < least) {
            least = d;
            best = a;
          }
        }
  }
  return best;
}
/** The region at a point. Simplified borders can put a port offshore or a border town next door, so the nearest region within reach (km) also counts. When the country is known, only its own regions are considered. */
export function areaAt(lon, lat, { reach = 20, cc } = {}) {
  if (!areas) return null;
  const k = `${lon},${lat},${reach},${cc}`;
  const own = cc && byCountry.get(cc);
  if (!found.has(k)) {
    if (found.size > 20000) found.clear();
    found.set(k, search(lon, lat, reach, own || areas));
  }
  return found.get(k);
}
/** Regions of a country that hold a place or come within reach (km) of it. */
export const areasNear = (o, reach, cc) => areasIn(cc).filter(a => search(o.lon, o.lat, reach, [a]));
export const shapes = () => ({
  type: "FeatureCollection",
  features: areas.map(a => ({
    type: "Feature",
    properties: { id: a.id, cc: a.cc, name: a.name, disputed: !!a.note, one: alone(a) },
    geometry: { type: "MultiPolygon", coordinates: a.polygons },
  })),
});
