// Redraws whatever is on screen from the current data and settings.
import { SECTIONS } from "../config.js";
import { S, D, T } from "../core/state.js";
import { html, render } from "../core/html.js";
import { think } from "../intel/pipeline.js";
import { lit } from "../intel/stories.js";
import { SECTION, title } from "./sections.js";
import { draw } from "./details.js";
import { drawStrip } from "./strip.js";
import { explained } from "./explainer.js";
import { keep } from "./keep.js";
import { paintMap } from "./map.js";

const $ = s => document.querySelector(s);
/** Whether a story is breaking right now, which lights up the logo. */
export const isLive = () => !T.at && lit(D.stories);
function drawNav() {
  const quiet = D.quiet.filter(q => !q.known).length;
  render(
    $("#nav"),
    html`${Object.entries(SECTIONS).map(
      ([k, s]) =>
        html`<button
          data-section="${k}"
          class="${k === "cases" ? "desk" : ""}"
          ${s.mark ? html`title="${s.name}"` : ""}
          ${k === S.section ? html`aria-current="page"` : ""}
        >
          ${
            s.mark
              ? html`<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><use href="#${s.mark}" /></svg>`
              : html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${s.icon}" /></svg>`
          }<span class="${s.mark ? "sr" : ""}">${s.name}</span
          >${k === "network" && quiet ? html`<b>${quiet}<span class="sr"> quiet spots</span></b>` : k === "cases" && S.cases.length ? html`<b class="calm">${S.cases.length}<span class="sr"> saved</span></b>` : ""}
        </button>`,
    )}`,
  );
}
export function drawBody() {
  $("#worktitle").textContent = title();
  keep($("#body"), () => render($("#body"), html`<div class="s-${S.section}">${SECTION[S.section]()}</div>`));
}
function drawLogo() {
  const on = isLive();
  const icon = $("link[rel=icon]");
  const file = on ? "icon-live.svg" : "icon.svg";
  $(".logo").classList.toggle("live", on);
  if (icon.getAttribute("href") !== file) icon.href = file;
}
/** Draw everything. Nothing is drawn while the tab is hidden: it catches up when someone comes back. */
export function paint() {
  if (document.hidden) return void (stale = true);
  stale = false;
  drawLogo();
  drawNav();
  drawBody();
  draw();
  drawStrip();
  paintMap();
  explained();
}
let stale = false;
document.addEventListener("visibilitychange", () => stale && paint());

let due = 0;
let cost = 0;
let again = 0;
/** Think and redraw soon. Feeds often arrive together, so this waits a moment and does the work once. A slower device waits longer, so it always has time to respond to touch. */
export function later() {
  due ||= setTimeout(
    () => {
      due = 0;
      const t = performance.now();
      const left = think();
      paint();
      cost = performance.now() - t;
      clearTimeout(again);
      if (left) again = setTimeout(later, left);
    },
    Math.min(1500, Math.max(150, cost * 4)),
  );
}
