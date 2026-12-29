// The pop-up window, short messages at the bottom, and what screen readers are told.
import { html, render } from "../core/html.js";

const $ = s => document.querySelector(s);
/** Tell screen reader users something, without showing it. */
export const say = t => ($("#live").textContent = t);
export function dialog(t, body) {
  const d = $("#dlg");
  d._last = null;
  render(
    d,
    html`<div class="pophead">
        <h2>${t}</h2>
        <button class="icon" data-do="shut" aria-label="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      ${body}`,
  );
  if (!d.open) d.showModal();
}
let toastT;
export function toast(t) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = t;
  el.className = "on";
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.className = ""), 2600);
}
export const copy = async (t, done) => {
  try {
    await navigator.clipboard.writeText(t);
    toast(done);
  } catch {
    dialog("Copy this", html`<textarea class="copy" rows="12" readonly>${t}</textarea>`);
  }
};
