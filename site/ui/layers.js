// The Layers and filters menu.
import { CATS, LAYERS, SHADES, PRESETS } from "../config.js";
import { S } from "../core/state.js";
import { html, render } from "../core/html.js";
import { sky, iso } from "./map.js";
import { glyph } from "./parts.js";
import { keep } from "./keep.js";

const $ = s => document.querySelector(s);
export function drawLayers() {
  const box = (g, id, mark, name) =>
    html`<label
      ><input
        type="checkbox"
        data-${g}="${id}"
        ${(g === "cat" ? S.cats : S.layers).includes(id) ? "checked" : ""}
      />${mark}<span>${name}</span></label
    >`;
  const dot = s => html`<span class="key" style="${s}"></span>`;
  const K = {
    events: "background:#ff9d3d",
    quiet: "border:2.5px solid var(--quiet)",
    links: "height:3px;border-radius:2px;background:#ff6b6b",
    chokes: "border-radius:0;transform:rotate(45deg) scale(.7);border:3px solid #93a3c0",
    plants: "background:#93a3c0",
    pops: "background:var(--ok);width:7px;height:7px",
    regions: "background:#a9d3ee",
    places: "border-radius:2px;border:1.5px solid var(--soft)",
    waters: "border-radius:2px;border:1.5px solid #7fa3cf",
    radar: "border-radius:2px;background:linear-gradient(90deg,#3b82c4,#5fd0a0)",
    heat: "border-radius:2px;background:#ff5252",
    lights: "border-radius:2px;background:linear-gradient(90deg,#10131c,#fff2c4)",
    photo: "border-radius:2px;background:linear-gradient(90deg,#1d4e7a,#6b8f57)",
  };
  const L = k => box("layer", k, dot(K[k]), LAYERS[k].name);
  const space = S.layers.some(k => ["heat", "lights", "photo"].includes(k));
  keep($("#layers"), () =>
    render(
      $("#layers"),
      html`<div class="pophead">
          <h2>Layers and filters</h2>
          <button class="icon" data-do="layers" aria-label="Close layers">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <h3>Quick views</h3>
        <div class="chips">
          ${Object.keys(PRESETS).map(p => html`<button class="btn" data-do="preset" data-val="${p}">${p}</button>`)}
        </div>
        <h3>Shade countries by</h3>
        ${Object.entries(SHADES).map(([k, n]) => html`<label><input type="radio" name="shade" data-set="shade" value="${k}" ${S.shade === k ? "checked" : ""} /><span class="key ring"></span><span>${n}</span></label>`)}
        <h3>On the map</h3>
        ${["events", "quiet", "links", "chokes", "plants", "places", "waters"].map(L)}
        <h3>
          Event types
          <button class="link" data-do="cats-all">
            ${S.cats.length === Object.keys(CATS).length ? "Hide all" : "Show all"}
          </button>
        </h3>
        ${Object.entries(CATS).map(([k, c]) => box("cat", k, glyph(k), c.name))}
        <h3>From space</h3>
        ${["heat", "lights", "photo", "radar"].map(L)}${
          space
            ? html`<div class="sky">
                  <label
                    >Day
                    <input
                      type="date"
                      id="skyday"
                      value="${sky.day}"
                      min="${iso(Date.now() - 90 * 864e5)}"
                      max="${iso(Date.now())}" /></label
                  ><button class="btn" data-do="skyweek">
                    ${sky.back ? "Back to " + sky.back : "Compare a week earlier"}
                  </button>
                </div>
                <p class="meta">
                  Heat shows fires, gas flares, volcanoes and sometimes strikes. City lights going dark can mean a power
                  cut, but cloud hides them too. Today's pictures arrive through the day.
                </p>`
            : ""
        }
        <h3>Network</h3>
        ${["pops", "regions"].map(L)}`,
    ),
  );
}
export function toggleLayers(show = $("#layers").hidden) {
  $("#layers").hidden = !show;
  $("#layersbtn").setAttribute("aria-expanded", show);
  document.body.classList.toggle("layering", show);
  if (show) {
    drawLayers();
    $("#layers").querySelector("button").focus();
  }
}
