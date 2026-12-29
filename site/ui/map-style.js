// How the map looks: symbols drawn in code, colours and layers.
import { CATS, SEV } from "../config.js";
import * as geo from "../core/geo.js";
import { pt } from "./map.js";

const none = { type: "FeatureCollection", features: [] };
const INK = "#141d30";
function canvas(size, draw, r = 2) {
  const c = document.createElement("canvas");
  c.width = c.height = size * r;
  const x = c.getContext("2d");
  x.scale(r, r);
  draw(x);
  return x.getImageData(0, 0, c.width, c.height);
}
export const icon = (cat, sev) => {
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
export const arrow = color =>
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
export const plant = color =>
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
export const hatch = () =>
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
export const choke = color =>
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
export function style() {
  const text = extra => ({ "text-font": ["Overpass"], "text-max-width": 8, ...extra });
  const local = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
  // Water is named in blue with wide letters, as on a printed map, so it isn't mistaken for a country.
  const wet = extra => text({ "text-letter-spacing": 0.09, "text-max-width": 7, ...extra });
  const wetInk = { "text-color": "#7fa3cf", "text-halo-color": INK, "text-halo-width": 1.2 };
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
      seas: { type: "geojson", data: new URL("data/seas.json", document.baseURI).href },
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
      // The tiles leave out the Red Sea, the Persian Gulf and the Black Sea, so seas come from our own list and only smaller waters from the tiles.
      {
        id: "seas",
        type: "symbol",
        source: "seas",
        maxzoom: 8,
        filter: ["<=", ["get", "rank"], ["step", ["zoom"], 0, 0.9, 1, 2.2, 2, 3, 3, 3.6, 4, 4.4, 5, 5.2, 7]],
        layout: wet({
          "text-field": ["get", "name"],
          "text-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            ["case", ["==", ["get", "rank"], 0], 11.5, 10.5],
            5,
            14,
          ],
          "symbol-sort-key": ["get", "rank"],
        }),
        paint: wetInk,
      },
      {
        id: "lakes",
        type: "symbol",
        source: "tiles",
        "source-layer": "water_name",
        minzoom: 4,
        filter: ["==", ["geometry-type"], "LineString"],
        layout: wet({ "symbol-placement": "line-center", "text-field": local, "text-size": 12 }),
        paint: wetInk,
      },
      {
        id: "bays",
        type: "symbol",
        source: "tiles",
        "source-layer": "water_name",
        minzoom: 8,
        filter: ["==", ["geometry-type"], "Point"],
        layout: wet({ "text-field": local, "text-size": 12 }),
        paint: wetInk,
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
          "text-field": local,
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
