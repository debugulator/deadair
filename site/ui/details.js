// The details panel: everything known about one country, event, place or link.
import { S, emit, on } from "../core/state.js";
import { html, render } from "../core/html.js";
import { ctry } from "../core/geo.js";
import { setFocus, fly, frame, paintMap } from "./map.js";
import { openParts } from "./pages/shared.js";
import { countryPage } from "./pages/country.js";
import { storyPage, eventPage } from "./pages/story.js";
import { regionPage } from "./pages/region.js";
import { soePage } from "./pages/emergencies.js";
import { planPage } from "./pages/plan.js";
import { quietPage, nodePage } from "./pages/network.js";
import { plantPage, chokePage } from "./pages/places.js";
import { linkPage, gPage } from "./pages/links.js";

const $ = s => document.querySelector(s);
export let ref = null;
const KINDS = {
  country: countryPage,
  story: storyPage,
  region: regionPage,
  soe: soePage,
  plan: planPage,
  event: eventPage,
  quiet: quietPage,
  node: nodePage,
  plant: plantPage,
  choke: chokePage,
  link: linkPage,
  g: gPage,
};
const parse = r => {
  const i = r.indexOf(":");
  return [r.slice(0, i), r.slice(i + 1)];
};
export const find = r => {
  const [k, id] = parse(r || "");
  return Object.hasOwn(KINDS, k) ? KINDS[k](id) : null;
};
export function draw() {
  const el = $("#insp");
  if (!ref) return;
  const v = find(ref);
  if (!v) return;
  const saved = S.cases.some(c => c.id === ref);
  const watching = v.watch && S.watch.includes(v.watch);
  el.style.setProperty("--c", v.color);
  render(
    el,
    html`<div class="ihead">
        <h2 id="ititle">${v.title}</h2>
        <button class="icon" data-do="close" aria-label="Close details">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <p>${v.sub}</p>
        <div class="acts">
          ${v.watch ? html`<button class="btn${watching ? " solid" : ""}" data-do="watch" data-val="${v.watch}" aria-pressed="${!!watching}">${watching ? "Watching" : "Watch"}</button>` : ""}${v.save ? html`<button class="btn${saved ? " solid" : ""}" data-do="save" aria-pressed="${saved}">${saved ? "Saved" : "Save"}</button>` : ""}<button
            class="btn"
            data-do="share"
          >
            Copy link</button
          >${v.country && ctry.has(v.country) ? html`<button class="btn" data-open="country:${v.country}">${ctry.get(v.country).name}</button>` : ""}
        </div>
      </div>
      <div class="ibody">${v.body}</div>`,
  );
  setFocus({ at: v.at, area: v.area, track: v.track, actors: v.actors, link: v.link });
}
export function openRef(r, { move = true } = {}) {
  ref = r;
  const el = $("#insp");
  if (!r) {
    el.hidden = true;
    el._last = null;
    setFocus(null);
    document.body.classList.remove("has-insp");
    paintMap();
    emit("route");
    return true;
  }
  const v = find(r);
  if (!v) {
    ref = null;
    return false;
  }
  el.hidden = false;
  document.body.classList.add("has-insp");
  draw();
  el.scrollTop = 0;
  if (v.until)
    v.until().then(
      () => ref === r && openRef(r, { move }),
      () => {},
    );
  if (move && v.frame) frame(...v.frame);
  else if (move && v.fly) fly(...v.fly);
  paintMap();
  emit("route");
  return true;
}
document.addEventListener(
  "toggle",
  e => {
    const k = e.target.dataset?.part;
    if (!k) return;
    const was = openParts.has(k);
    e.target.open ? openParts.add(k) : openParts.delete(k);
    if ((k === "posts" || k === "goals") && e.target.open && !was) draw();
  },
  true,
);
on("details", draw);
