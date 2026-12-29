import { DAY } from "../core/time.js";
import { Map as GLMap, Popup, Marker } from "../vendor/maplibre-gl.mjs";
import { CATS, SEV, REGIONAL } from "../config.js";
import { S, D, T, now, emit } from "../core/state.js";
import * as geo from "../core/geo.js";
import { html, node, render, url } from "../core/html.js";
import { areas, shapes, alone } from "../core/areas.js";
import { actor } from "../intel/relations.js";
import { breakdown, darkCountries } from "../intel/regional.js";
import { shown } from "./filters.js";
import { sourced } from "./parts.js";
import { warningsFor, average, allWarned, shade } from "../intel/travel.js";
import { icon, arrow, plant, hatch, choke, LINKS, TINT, style } from "./map-style.js";

const $ = s => document.querySelector(s);
export let map;
export let ready = false;
let popup;
let open = () => {};
const setData = (id, features) => map.getSource(id)?.setData({ type: "FeatureCollection", features });
export const pt = (o, properties) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [o.lon, o.lat] },
  properties,
});
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
export const phone = () => innerWidth <= 900;
const HOT = ["events", "chokes", "plants", "check", "blot-rings", "regions", "pops", "tips", "arcs"];
const REF = {
  events: "event:",
  "blot-rings": "quiet:",
  regions: "node:",
  pops: "node:",
  plants: "plant:",
  chokes: "choke:",
  arcs: "link:",
  tips: "link:",
};
export function makeMap(onOpen) {
  open = onOpen;
  const w = $("#map").clientWidth;
  map = new GLMap({
    container: "map",
    style: style(),
    center: phone() ? [30, 28] : [14, 24],
    zoom: phone() ? 0.9 : Math.max(0.6, Math.log2(w / 512) + 0.05),
    minZoom: 0.2,
    maxZoom: 14,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });
  map.on("style.load", () => {
    for (const c in CATS) for (const s of [1, 2, 3]) map.addImage(`${c}-${s}`, icon(c, s), { pixelRatio: 2 });
    for (const k in LINKS) map.addImage("tip-" + k, arrow(LINKS[k][0]), { pixelRatio: 2 });
    map.addImage("hatch", hatch(), { pixelRatio: 2 });
    map.addImage("plant-0", plant("#93a3c0"), { pixelRatio: 2 });
    map.addImage("plant-1", plant(SEV[3].color), { pixelRatio: 2 });
    [
      ["0", "#93a3c0"],
      ["1", SEV[1].color],
      ["2", SEV[2].color],
      ["3", SEV[3].color],
    ].forEach(([k, c]) => map.addImage("choke-" + k, choke(c), { pixelRatio: 2 }));
  });
  map.on("error", e => console.debug("map:", e.error?.message)); // missing tiles leave the built-in world map in place
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  popup = new Popup({ closeButton: false, closeOnClick: false, offset: 16, maxWidth: "300px", focusAfterOpen: false });
  const pad = matchMedia("(pointer:coarse)").matches ? 14 : 5;
  const hit = p => {
    const h = map.queryRenderedFeatures(
      [
        [p.x - pad, p.y - pad],
        [p.x + pad, p.y + pad],
      ],
      { layers: HOT },
    );
    return HOT.map(l => h.find(f => f.layer.id === l)).find(Boolean);
  };
  const country = p => map.queryRenderedFeatures(p, { layers: ["land"] })[0]?.properties.cc;
  const region = p => map.queryRenderedFeatures(p, { layers: ["area-shade"] })[0]?.properties;
  if (matchMedia("(hover:hover)").matches)
    map.on("mousemove", e => {
      const f = hit(e.point);
      map.getCanvas().style.cursor = f ? "pointer" : "";
      if (!f) {
        const a = region(e.point);
        const cc = a ? null : country(e.point);
        const r =
          S.shade !== "risk" ? null : a ? D.regional.find(x => x.id === a.id) : D.ratings.find(x => x.cc === cc);
        if (!a && !r?.level.sev) return popup.remove();
        const land = (a && geo.ctry.get(a.cc)?.name) || "";
        const nation =
          a &&
          !r &&
          S.shade === "risk" &&
          !divide().split.has(a.cc) &&
          D.ratings.find(x => x.cc === a.cc && x.level.sev);
        return popup
          .setLngLat(e.lngLat)
          .setDOMContent(
            node(
              html`${a ? `${a.name}, ${land}` : r.name}<br /><span
                  >${r ? `Risk ${r.score} of 100, ${r.level.name.toLowerCase()}` : nation ? `Nothing recorded here. ${land}: risk ${nation.score}` : S.shade === "risk" ? "Nothing recorded here" : "Open for details"}</span
                >`,
            ),
          )
          .addTo(map);
      }
      const p = f.properties;
      popup
        .setLngLat(f.geometry.type === "Point" ? f.geometry.coordinates : e.lngLat)
        .setDOMContent(node(html`${p.title}<br /><span>${p.sub}</span>`))
        .addTo(map);
    });
  map.on("mouseout", () => popup.remove());
  map.on("click", e => {
    const f = hit(e.point);
    popup.remove();
    if (f) {
      const r = REF[f.layer.id];
      return r && open(r + f.properties.id);
    }
    const a = region(e.point);
    const cc = country(e.point);
    open(a ? "region:" + a.id : cc ? "country:" + cc : null);
  });
  map.on("load", () => {
    ready = true;
    satellite();
    radar();
    emit("data");
  });
}
/** A gentle curve between two places, going the short way round the world, with the angle it arrives at. */
function curve(a, b) {
  let lon = b.lon;
  if (lon - a.lon > 180) lon -= 360;
  if (a.lon - lon > 180) lon += 360;
  const dx = lon - a.lon;
  const dy = b.lat - a.lat;
  const cx = (a.lon + lon) / 2 - dy * 0.22;
  const cy = Math.min(82, Math.max(-60, (a.lat + b.lat) / 2 + dx * 0.22));
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const t = (i / 28) * 0.97;
    const u = 1 - t;
    pts.push([u * u * a.lon + 2 * u * t * cx + t * t * lon, u * u * a.lat + 2 * u * t * cy + t * t * b.lat]);
  }
  const m = y => (Math.log(Math.tan(Math.PI / 4 + (y * Math.PI) / 360)) * 180) / Math.PI;
  const [p, q] = pts.slice(-2);
  return { pts, turn: (Math.atan2(q[0] - p[0], m(q[1]) - m(p[1])) * 180) / Math.PI };
}
let focus = null;
/** Which item is open, so the map can ring it and fade unrelated links. */
export function setFocus(f) {
  focus = f;
}
export function paintMap() {
  if (!ready) return;
  const on = k => S.layers.includes(k);
  const live = !T.at;
  setData(
    "events",
    on("events")
      ? shown().map(e =>
          pt(e, {
            id: e.id,
            icon: `${e.cat}-${e.sev}`,
            o: e.sev * 10 + (e.cat === "conflict" ? 5 : 0),
            title: e.title,
            sub: e.place + (e.items ? ", " + sourced(e) : ""),
          }),
        )
      : [],
  );
  const nodes = key =>
    setData(
      key,
      live && on(key)
        ? D[key].map(r =>
            pt(r, {
              id: r.id,
              state: r.state,
              title: `${r.net}, ${r.name}`,
              sub: r.words,
              o: r.state === "ok" ? 0 : r.state === "work" ? 1 : 2,
            }),
          )
        : [],
    );
  nodes("pops");
  nodes("regions");
  setData(
    "blots",
    on("quiet")
      ? D.quiet
          .filter(q => live || q.since <= now())
          .map(q =>
            pt(q, {
              id: q.id,
              title: q.name + " has gone quiet",
              sub: q.signals[0].says,
              old: !!q.known,
              size: Math.min(1.8, 0.85 + q.score * 0.25),
            }),
          )
      : [],
  );
  setData("check", D.check ? D.check.map(c => pt(c, { ...c, title: c.name, sub: c.words })) : []);
  const risky = new Set(D.near.map(n => n.plant.id));
  setData(
    "plants",
    on("plants") || (risky.size && S.shade === "risk")
      ? D.plants
          .filter(p => on("plants") || risky.has(p.id))
          .map(p =>
            pt(p, {
              id: p.id,
              icon: risky.has(p.id) ? "plant-1" : "plant-0",
              o: risky.has(p.id) ? 1 : 0,
              title: p.name + " nuclear plant",
              sub: risky.has(p.id) ? "Danger reported nearby" : "Nothing reported nearby",
            }),
          )
      : [],
  );
  setData(
    "chokes",
    on("chokes")
      ? D.chokes.map(c =>
          pt(c, {
            id: c.name,
            icon: "choke-" + c.sev,
            title: c.name,
            sub: c.reports ? `${c.reports} conflict event${c.reports === 1 ? "" : "s"} within 450 km` : "Calm",
          }),
        )
      : [],
  );
  const arcs = [];
  const tips = [];
  if (on("links") || S.section === "links")
    for (const l of D.links) {
      const a = actor(l.from);
      const b = actor(l.to);
      if (!a || !b || geo.km(a, b) < 120) continue;
      const c = curve(a, b);
      const dim =
        (!!focus?.actors && !focus.actors.some(x => x === l.from || x === l.to)) ||
        (!!focus?.link && focus.link !== l.id);
      const p = {
        id: l.id,
        color: LINKS[l.type][0],
        w: Math.min(6, 1.2 + l.n * 0.5),
        dim,
        icon: "tip-" + l.type,
        turn: c.turn,
        title: `${a.name}: ${LINKS[l.type][1]} ${b.name}`,
        sub: `${l.n} event${l.n === 1 ? "" : "s"} in 7 days`,
      };
      arcs.push({ type: "Feature", geometry: { type: "LineString", coordinates: c.pts }, properties: p });
      if (l.type !== "clash" && l.type !== "incident")
        tips.push({ type: "Feature", geometry: { type: "Point", coordinates: c.pts.at(-1) }, properties: p });
    }
  setData("arcs", arcs);
  setData("tips", tips);
  const cut = divide();
  const levels = {
    risk: () => D.ratings.map(r => [r.cc, r.level.sev]),
    advice: () => allWarned(D).map(cc => [cc, shade(average(warningsFor(cc, D)))]),
    activity: () => D.activity.map(a => [a.cc, a.out >= 6 ? 3 : a.out >= 2 ? 2 : a.out ? 1 : 0]),
    home: () => D.home.map(h => [h.cc, h.level]),
    net: () => [...darkCountries(D.quiet, now())],
    wars: () => Object.entries(D.wars).map(([cc, w]) => [cc, w.tier === 1 ? 3 : 2]),
    none: () => [],
  };
  const shaded = levels[S.shade]().filter(x => x[1] && !cut.split.has(x[0]));
  paintAreas(cut);
  map.setPaintProperty(
    "shade",
    "fill-color",
    shaded.length
      ? ["match", ["get", "cc"], ...shaded.flatMap(([cc, l]) => [cc, TINT[l]]), "rgba(0,0,0,0)"]
      : "rgba(0,0,0,0)",
  );
  for (const l of ["names", "towns", "area-names"])
    map.setLayoutProperty(l, "visibility", on("places") ? "visible" : "none");
  for (const l of ["seas", "lakes", "bays"]) map.setLayoutProperty(l, "visibility", on("waters") ? "visible" : "none");
  setData(
    "area-open",
    focus?.area
      ? [{ type: "Feature", geometry: { type: "MultiPolygon", coordinates: focus.area.polygons }, properties: {} }]
      : [],
  );
  setData("picked", focus?.at ? [pt(focus.at, {})] : []);
  setData(
    "track",
    focus?.track
      ? [{ type: "Feature", geometry: { type: "LineString", coordinates: focus.track }, properties: {} }]
      : [],
  );
  legend();
  credit();
}
export function fly(o, z) {
  if (!map) return;
  map.easeTo({
    center: [o.lon, o.lat],
    zoom: Math.max(map.getZoom(), z),
    offset: phone() ? [0, -innerHeight * 0.2] : [0, 0],
    duration: calm() ? 0 : 700,
  });
}
/** Show two places at once. */
export function frame(a, b) {
  if (!map) return;
  let lon = b.lon;
  if (lon - a.lon > 180) lon -= 360;
  if (a.lon - lon > 180) lon += 360;
  map.fitBounds(
    [
      [Math.min(a.lon, lon), Math.min(a.lat, b.lat)],
      [Math.max(a.lon, lon), Math.max(a.lat, b.lat)],
    ],
    {
      padding: phone()
        ? { top: 70, left: 50, right: 50, bottom: innerHeight * 0.46 + 20 }
        : { top: 90, left: 90, right: 90, bottom: 130 },
      maxZoom: 5,
      duration: calm() ? 0 : 700,
    },
  );
}
export function pulse(o, color) {
  if (!ready || calm()) return;
  const el = document.createElement("div");
  const p = document.createElement("div");
  p.className = "pulse";
  p.style.setProperty("--c", color);
  el.append(p);
  const m = new Marker({ element: el }).setLngLat([o.lon, o.lat]).addTo(map);
  setTimeout(() => m.remove(), 15000);
}
/* ---------- Pictures from space ---------- */
export const iso = t => new Date(t).toISOString().slice(0, 10);
export const sky = { day: iso(Date.now() - DAY) };
const GIBS = "https://gibs.earthdata.nasa.gov/";
const SKY = {
  photo: d => ({
    tiles: [
      `${GIBS}wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
    ],
    maxzoom: 9,
    before: "water",
  }),
  lights: d => ({
    tiles: [
      `${GIBS}wmts/epsg3857/best/VIIRS_NOAA20_DayNightBand/default/${d}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    ],
    maxzoom: 7,
    before: "water",
  }),
  heat: d => ({
    tiles: [
      `${GIBS}wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All&STYLES=&FORMAT=image/png&TRANSPARENT=TRUE&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&TIME=${d}&BBOX={bbox-epsg-3857}`,
    ],
    maxzoom: 9,
    before: "names",
  }),
};
export function satellite() {
  if (!ready) return;
  const pics = S.layers.includes("photo") || S.layers.includes("lights");
  for (const k in SKY) {
    if (map.getLayer(k)) {
      map.removeLayer(k);
      map.removeSource(k);
    }
    if (!S.layers.includes(k)) continue;
    const { before, ...src } = SKY[k](sky.day);
    map.addSource(k, { type: "raster", tileSize: 256, ...src });
    map.addLayer({ id: k, type: "raster", source: k, paint: { "raster-fade-duration": 0 } }, before);
  }
  for (const l of ["water", "sea-detail"]) map.setLayoutProperty(l, "visibility", pics ? "none" : "visible");
  for (const l of ["shade", "area-shade", "area-blank"]) map.setPaintProperty(l, "fill-opacity", pics ? 0 : 1);
}
export function radar() {
  if (!ready) return;
  if (map.getLayer("radar")) {
    map.removeLayer("radar");
    map.removeSource("radar");
  }
  if (S.layers.includes("radar") && D.radar) {
    map.addSource("radar", { type: "raster", tiles: [D.radar], tileSize: 256, maxzoom: 7 });
    map.addLayer({ id: "radar", type: "raster", source: "radar", paint: { "raster-opacity": 0.65 } }, "names");
  }
}
const WHOLE = { levels: new Map(), split: new Set() };
const OPEN = { ...WHOLE, on: true };
let cutFor = {};
/** How to draw regions right now. on: borders are shown and every region can be opened. split: countries coloured region by region, because enough is known. The rest keep their national colour. */
export function divide() {
  if (!S.split || !areas) return WHOLE;
  if (!REGIONAL.includes(S.shade)) return OPEN;
  const key = [S.shade, D.regional, D.quiet, D.deaths, T.at];
  if (cutFor.key?.every((k, i) => k === key[i])) return cutFor.cut;
  return (cutFor = { key, cut: { ...breakdown(S.shade, D, now()), on: true } }).cut;
}
let drawn = false;
let lastCut = null;
function paintAreas(cut) {
  if (cut === lastCut || !areas) return;
  lastCut = cut;
  if (!drawn && cut.on) {
    drawn = true;
    const all = shapes();
    map.getSource("areas").setData(all);
    map.getSource("area-names").setData({
      type: "FeatureCollection",
      features: areas.map(a => pt(a, { cc: a.cc, name: a.name, one: alone(a) })),
    });
  }
  const mine = ["in", ["get", "cc"], ["literal", [...cut.split]]];
  const lit = [...cut.levels].filter(x => x[1]);
  const known = [...cut.levels.keys()];
  const all = cut.on ? ["!", ["get", "one"]] : ["boolean", false];
  for (const l of ["area-shade", "area-lines", "area-names"]) map.setFilter(l, all);
  map.setFilter("area-disputed", ["all", all, ["get", "disputed"]]);
  map.setLayoutProperty("states", "visibility", cut.on ? "none" : "visible");
  map.setFilter("area-blank", ["all", mine, ["!", ["in", ["get", "id"], ["literal", known]]]]);
  map.setPaintProperty(
    "area-shade",
    "fill-color",
    lit.length
      ? ["match", ["get", "id"], ...lit.flatMap(([id, l]) => [id, TINT[l]]), "rgba(0,0,0,0)"]
      : "rgba(0,0,0,0)",
  );
}
function legend() {
  const split = divide().split.size;
  const sw = (c, t) => html`<span><i style="background:${c}"></i>${t}</span>`;
  const L = {
    risk: ["Watch", "Serious", "Severe"],
    advice: ["Avoid parts", "Avoid non-essential", "Avoid all travel"],
    activity: ["1 event", "2 to 5", "6 or more"],
    home: ["1 sign", "2 signs", "3 or more"],
    net: ["Small drop", "Quarter or more", "Half or more"],
    wars: split ? ["25+ deaths", "100+", "1,000+"] : [null, "1,000+ deaths", "10,000+ deaths"],
  }[S.shade];
  const names = {
    risk: "Risk",
    advice: "Travel warnings",
    activity: "Actions abroad",
    home: "Warning signs at home",
    net: "Internet drop",
    wars: split ? "Deaths in a year" : "Deadliest conflicts",
  };
  const arcs = S.layers.includes("links") || S.section === "links";
  render(
    $("#legend"),
    html`${L ? html`<b>${names[S.shade]}</b>${L.map((t, i) => t && sw(TINT[i + 1], t))}` : ""}${split ? html`<span><i class="hatch"></i>Nothing recorded</span>` : ""}${
      arcs && D.links.length
        ? Object.entries({ attack: "Attack", clash: "Clash", diplomatic: "Diplomatic", incident: "Incident" })
            .filter(([k]) => D.links.some(l => l.type === k))
            .map(([k, t]) => html`<span><i class="ln" style="background:${LINKS[k][0]}"></i>${t}</span>`)
        : ""
    }`,
  );
}
const HOME = [
  ["OpenStreetMap", "https://www.openstreetmap.org/copyright"],
  ["OpenFreeMap", "https://openfreemap.org"],
  ["MapLibre", "https://maplibre.org"],
];
function credit() {
  const more = [
    ...HOME,
    ...(S.layers.some(l => SKY[l]) ? [["NASA GIBS", "https://earthdata.nasa.gov/gibs"]] : []),
    ...(S.layers.includes("radar") ? [["RainViewer", "https://www.rainviewer.com"]] : []),
  ];
  render(
    $("#credit"),
    html`${more.map((x, i) => html`${i ? ", " : "© "}<a href="${url(x[1])}" target="_blank" rel="noopener noreferrer">${x[0]}</a>`)}`,
  );
}
