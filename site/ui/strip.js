// The time strip: how busy each moment was, and a slider to look back.
import { S, D, T, WINDOWS, emit } from "../core/state.js";
import { html, render } from "../core/html.js";
import { stamp } from "../core/time.js";
import { histogram } from "../intel/analysis.js";

const $ = s => document.querySelector(s);
const NAMES = { 24: "24 hours", 72: "3 days", 168: "7 days", 720: "30 days" };
const STEPS = 96;
let span = [0, 0];
let timer = null;
const PLAY = "M7 4.5v15l12-7.5z";
const STOP = "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z";
export function drawStrip() {
  const el = $("#strip");
  const end = Date.now();
  const days = Math.max(2, S.win / 24);
  const from = end - days * 864e5;
  if (!T.at) span = [from, end];
  const n = 48;
  const bins = histogram(
    D.events.filter(e => S.cats.includes(e.cat) && e.sev >= S.sev),
    span[0],
    span[1],
    n,
  );
  const top = Math.max(1, ...bins.map(b => b.conflict + b.other));
  const pos = T.at ? Math.round(((T.at - span[0]) / (span[1] - span[0])) * STEPS) : STEPS;
  const w = 100 / n;
  const at = document.activeElement?.id === "scrub";
  render(
    el,
    html`<button
        class="icon"
        data-do="play"
        aria-label="${timer ? "Pause" : "Play the past " + (days === 2 ? "2 days" : NAMES[S.win])}"
      >
        <svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><path d="${timer ? STOP : PLAY}" /></svg>
      </button>
      <div class="track">
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
          ${bins.map((b, i) => {
            const all = b.conflict + b.other;
            const h = Math.sqrt(all / top) * 30;
            const c = all ? (h * b.conflict) / all : 0;
            const o = h - c;
            return html`<rect
                class="o"
                x="${(i * w + 0.25).toFixed(2)}"
                width="${(w - 0.5).toFixed(2)}"
                y="${(30 - c - o).toFixed(1)}"
                height="${o.toFixed(1)}"
              /><rect
                class="c"
                x="${(i * w + 0.25).toFixed(2)}"
                width="${(w - 0.5).toFixed(2)}"
                y="${(30 - c).toFixed(1)}"
                height="${c.toFixed(1)}"
              />`;
          })}
        </svg>
        <input
          id="scrub"
          type="range"
          min="0"
          max="${STEPS}"
          value="${pos}"
          aria-label="Look back in time"
          aria-valuetext="${T.at ? stamp(T.at) : "Live"}"
        />
      </div>
      <label class="range"
        ><span class="sr">Time range</span
        ><select id="win">
          ${WINDOWS.map(x => html`<option value="${x}" ${x === S.win ? "selected" : ""}>${NAMES[x]}</option>`)}
        </select></label
      >`,
  );
  if ($("#scrub")) $("#scrub").value = pos;
  if (at) $("#scrub")?.focus();
  const p = $("#past");
  p.hidden = !T.at;
  if (T.at)
    render(p, html`<span>Showing ${stamp(T.at)}</span><button class="btn solid" data-do="live">Back to live</button>`);
}
export function setTime(step) {
  const s = +step;
  T.at = s >= STEPS ? null : span[0] + ((span[1] - span[0]) * s) / STEPS;
  emit("time");
}
export function play() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    return drawStrip();
  }
  let s = T.at ? Math.round(((T.at - span[0]) / (span[1] - span[0])) * STEPS) : 0;
  if (s >= STEPS - 1) s = 0;
  timer = setInterval(() => {
    s += 1;
    if (s >= STEPS) {
      clearInterval(timer);
      timer = null;
    }
    setTime(s);
  }, 260);
  setTime(s);
}
export function live() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  T.at = null;
  emit("time");
}
