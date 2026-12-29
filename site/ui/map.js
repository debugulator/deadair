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

const $ = s => document.querySelector(s);
const none = { type: "FeatureCollection", features: [] };
const INK = "#141d30";
const DAY = 864e5;
export let map;
export let ready = false;
let popup;
let open = () => {};
const setData = (id, features) => map.getSource(id)?.setData({ type: "FeatureCollection", features });
const pt = (o, properties) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [o.lon, o.lat] },
  properties,
});
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
export const phone = () => innerWidth <= 900;

function canvas(size, draw, r = 2) {
  const c = document.createElement("canvas");
  c.width = c.height = size * r;
  const x = c.getContext("2d");
  x.scale(r, r);
  draw(x);
  return x.getImageData(0, 0, c.width, c.height);
}
const icon = (cat, sev) => {
  const size = { 1: 22, 2: 28, 3: 36 }[sev];
  return canvas(size + 4, x => {
    x.translate(2, 2);
    x.beginPath();
    x.arc(size / 2, size / 2, size / 2, 0, 7);
    x.fillStyle = SEV[sev].color;
    x.fill();
    x.lineWidth = 1.5;
    x.strokeStyle = INK;
    x.stroke();
    const k = (size * 0.62) / 24;
    x.translate(size * 0.19, size * 0.19);
    x.scale(k, k);
    const p = new Path2D(CATS[cat].d);
    if (CATS[cat].fill) {
      x.fillStyle = INK;
      x.fill(p);
    } else {
      x.strokeStyle = INK;
      x.lineWidth = 2.8;
      x.lineCap = x.lineJoin = "round";
      x.stroke(p);
    }
  });
};
const arrow = color =>
  canvas(16, x => {
    x.fillStyle = color;
    x.strokeStyle = INK;
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(8, 1);
    x.lineTo(14.5, 14);
    x.lineTo(8, 10.5);
    x.lineTo(1.5, 14);
    x.closePath();
    x.fill();
    x.stroke();
  });
const plant = color =>
  canvas(16, x => {
    x.translate(8, 8);
    x.fillStyle = INK;
    x.beginPath();
    x.arc(0, 0, 7.5, 0, 7);
    x.fill();
    x.fillStyle = color;
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      x.moveTo(0, 0);
      x.arc(0, 0, 6.4, i * 2.094 - 2.094, i * 2.094 - 1.047);
      x.fill();
    }
    x.fillStyle = INK;
    x.beginPath();
    x.arc(0, 0, 1.9, 0, 7);
    x.fill();
  });
const hatch = () =>
  canvas(8, x => {
    x.strokeStyle = "rgba(147,163,192,.42)";
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(-1, 9);
    x.lineTo(9, -1);
    x.moveTo(-1, 1);
    x.lineTo(1, -1);
    x.moveTo(7, 9);
    x.lineTo(9, 7);
    x.stroke();
  });
const choke = color =>
  canvas(18, x => {
    x.translate(9, 9);
    x.rotate(Math.PI / 4);
    x.fillStyle = INK;
    x.strokeStyle = color;
    x.lineWidth = 2.2;
    x.beginPath();
    x.rect(-4.6, -4.6, 9.2, 9.2);
    x.fill();
    x.stroke();
  });
export const LINKS = {
  attack: ["#ff6b6b", "attacks on"],
  clash: ["#ff9d3d", "clashes with"],
  diplomatic: ["#8fc3e8", "diplomatic action against"],
  incident: ["#e3d27a", "airspace or border incident with"],
};
export const TINT = { 1: "#5f583f", 2: "#875628", 3: "#933339" };

const at = z => ["interpolate", ["linear"], ["zoom"], ...z];
const state = (...v) => ["match", ["get", "state"], ...v];
function style() {
  const text = extra => ({ "text-font": ["Overpass"], "text-max-width": 8, ...extra });
  const halo = { "text-halo-color": INK, "text-halo-width": 1.4 };
  const src = {};
  for (const k of [
    "areas",
    "area-names",
    "area-open",
    "track",
    "arcs",
    "tips",
    "blots",
    "pops",
    "regions",
    "check",
    "plants",
    "chokes",
    "events",
    "picked",
  ])
    src[k] = { type: "geojson", data: none };
  return {
    version: 8,
    transition: { duration: 0 },
    sources: {
      ...src,
      land: { type: "geojson", data: geo.countries },
      names: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: geo.countries.features
            .filter(f => f.properties.pop > 0)
            .map(f => pt(f.properties, { name: f.properties.short, pop: f.properties.pop })),
        },
      },
      tiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": INK } },
      { id: "land", type: "fill", source: "land", paint: { "fill-color": "#2a3954", "fill-antialias": false } },
      { id: "shade", type: "fill", source: "land", paint: { "fill-color": "rgba(0,0,0,0)", "fill-antialias": false } },
      {
        id: "area-shade",
        type: "fill",
        source: "areas",
        filter: ["in", "cc", ""],
        paint: { "fill-color": "rgba(0,0,0,0)", "fill-antialias": false },
      },
      { id: "area-blank", type: "fill", source: "areas", filter: ["in", "cc", ""], paint: { "fill-pattern": "hatch" } },
      {
        id: "water",
        type: "fill",
        source: "tiles",
        "source-layer": "water",
        minzoom: 4,
        filter: ["!=", ["get", "class"], "ocean"],
        paint: { "fill-color": INK },
      },
      {
        id: "sea-detail",
        type: "fill",
        source: "tiles",
        "source-layer": "water",
        minzoom: 6,
        paint: { "fill-color": INK },
      },
      {
        id: "roads",
        type: "line",
        source: "tiles",
        "source-layer": "transportation",
        minzoom: 6,
        filter: ["in", "class", "motorway", "trunk", "primary"],
        paint: { "line-color": "#3f5071", "line-width": at([6, 0.5, 12, 3]) },
      },
      {
        id: "states",
        type: "line",
        source: "tiles",
        "source-layer": "boundary",
        minzoom: 4,
        filter: ["==", "admin_level", 4],
        paint: { "line-color": "#3c4d6d", "line-width": 0.8, "line-dasharray": [3, 2] },
      },
      {
        id: "area-lines",
        type: "line",
        source: "areas",
        filter: ["in", "cc", ""],
        paint: {
          "line-color": "#4d6085",
          "line-width": at([1, 0.25, 3, 0.6, 6, 1.1]),
          "line-opacity": at([1, 0.45, 3, 1]),
        },
      },
      {
        id: "area-disputed",
        type: "line",
        source: "areas",
        filter: ["in", "cc", ""],
        paint: { "line-color": "#c0cbdf", "line-width": at([1, 0.6, 6, 1.6]), "line-dasharray": [2, 2] },
      },
      {
        id: "area-open",
        type: "line",
        source: "area-open",
        layout: { "line-join": "round" },
        paint: { "line-color": "#e8edf6", "line-width": 2 },
      },
      {
        id: "borders",
        type: "line",
        source: "land",
        paint: { "line-color": "#55688c", "line-width": at([1, 0.5, 6, 1.4]) },
      },
      {
        id: "names",
        type: "symbol",
        source: "names",
        maxzoom: 6,
        filter: [">", ["get", "pop"], ["step", ["zoom"], 45e6, 2.5, 8e6, 3.5, 0]],
        layout: text({ "text-field": ["get", "name"], "text-size": at([1, 11, 5, 15]) }),
        paint: { "text-color": "#a9b7d0", ...halo },
      },
      {
        id: "area-names",
        type: "symbol",
        source: "area-names",
        minzoom: 3.6,
        maxzoom: 7,
        filter: ["in", "cc", ""],
        layout: text({ "text-field": ["get", "name"], "text-size": 11.5 }),
        paint: { "text-color": "#8fa0bf", ...halo },
      },
      {
        id: "towns",
        type: "symbol",
        source: "tiles",
        "source-layer": "place",
        minzoom: 4,
        filter: ["in", "class", "city", "town", "village"],
        layout: text({
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]],
          "text-size": ["match", ["get", "class"], "city", 13, 11.5],
          "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
        }),
        paint: { "text-color": "#c0cbdf", ...halo },
      },
      {
        id: "blots",
        type: "circle",
        source: "blots",
        paint: {
          "circle-radius": at([1, ["*", 15, ["get", "size"]], 6, ["*", 46, ["get", "size"]]]),
          "circle-color": "#080c16",
          "circle-blur": 0.75,
          "circle-opacity": ["case", ["get", "old"], 0.45, 0.92],
        },
      },
      {
        id: "arcs",
        type: "line",
        source: "arcs",
        layout: { "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["get", "w"],
          "line-opacity": ["case", ["get", "dim"], 0.22, 0.85],
        },
      },
      {
        id: "tips",
        type: "symbol",
        source: "tips",
        layout: {
          "icon-image": ["get", "icon"],
          "icon-rotate": ["get", "turn"],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
        paint: { "icon-opacity": ["case", ["get", "dim"], 0.25, 1] },
      },
      {
        id: "track",
        type: "line",
        source: "track",
        paint: { "line-color": "#e8edf6", "line-width": 1.6, "line-dasharray": [2, 2] },
      },
      {
        id: "pops",
        type: "circle",
        source: "pops",
        layout: { "circle-sort-key": ["get", "o"] },
        paint: {
          "circle-radius": at([1, state("down", 3.2, 1.9), 6, state("down", 7, 5)]),
          "circle-color": state("down", INK, "slow", "#ff9d3d", "work", "#5b6f92", "#6fa3c8"),
          "circle-stroke-width": state("down", 1.6, 0),
          "circle-stroke-color": "#b79bff",
        },
      },
      {
        id: "regions",
        type: "circle",
        source: "regions",
        layout: { "circle-sort-key": ["get", "o"] },
        paint: {
          "circle-radius": at([1, 4.2, 6, 9]),
          "circle-color": state("down", INK, "unknown", INK, "slow", "#ff9d3d", "#a9d3ee"),
          "circle-stroke-width": state("down", 2.4, 1.4),
          "circle-stroke-color": state("down", "#b79bff", "unknown", "#6b7b98", INK),
        },
      },
      {
        id: "blot-rings",
        type: "circle",
        source: "blots",
        paint: {
          "circle-radius": at([1, ["*", 8, ["get", "size"]], 6, ["*", 22, ["get", "size"]]]),
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-width": 2.4,
          "circle-stroke-color": "#b79bff",
          "circle-stroke-opacity": ["case", ["get", "old"], 0.5, 1],
        },
      },
      {
        id: "plants",
        type: "symbol",
        source: "plants",
        layout: {
          "icon-image": ["get", "icon"],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "symbol-sort-key": ["get", "o"],
          "icon-size": at([1, 0.7, 5, 1.25]),
        },
      },
      {
        id: "chokes",
        type: "symbol",
        source: "chokes",
        layout: {
          "icon-image": ["get", "icon"],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-size": at([1, 0.9, 5, 1.3]),
        },
      },
      {
        id: "check",
        type: "circle",
        source: "check",
        paint: {
          "circle-radius": 8,
          "circle-color": state("ok", "#5fd0a0", "wait", "#6b7b98", "#ff5252"),
          "circle-stroke-width": 2,
          "circle-stroke-color": "#e8edf6",
        },
      },
      {
        id: "events",
        type: "symbol",
        source: "events",
        layout: {
          "icon-image": ["get", "icon"],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "symbol-sort-key": ["get", "o"],
          "icon-size": at([0, 0.62, 2.5, 0.85, 5, 1.1]),
        },
      },
      {
        id: "picked",
        type: "circle",
        source: "picked",
        paint: {
          "circle-radius": 25,
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#e8edf6",
        },
      },
    ],
  };
}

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
