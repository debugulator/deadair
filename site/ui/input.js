// Turns clicks, typing and keys into actions.
import { NAME, SECTIONS } from "../config.js";
import { S, D, save } from "../core/state.js";
import { checkSite } from "../feeds/network.js";
import * as gl from "./map.js";
import * as details from "./details.js";
import { local } from "./sections/shared.js";
import { about } from "./about.js";
import { setTime, live } from "./strip.js";
import { focusSearch } from "./search.js";
import { dialog } from "./dialogs.js";
import { drawLayers, toggleLayers } from "./layers.js";
import { toggleAlerts } from "./alerts.js";
import { pick } from "./explainer.js";
import { sheet, draggable } from "./sheet.js";
import { paint, drawBody } from "./paint.js";
import { DO, change, section, openIt, layer, run, set } from "./actions.js";

const $ = s => document.querySelector(s);
/** Start listening. */
export function listen() {
  document.addEventListener("click", e => {
    const x = e.target.closest("[data-open],[data-do],[data-goto],[data-section],[data-set][data-val]");
    if (e.target === $("#dlg")) return $("#dlg").close();
    if (!x) return;
    const d = x.dataset;
    if (d.section) section(d.section);
    else if (d.set) set(d.set, d.val);
    else run({ open: d.open, do: d.do, val: d.val, goto: d.goto });
  });
  document.addEventListener("input", e => {
    const d = e.target.dataset;
    if (d.local === "q" || d.local === "host" || d.local === "place") {
      local[d.local] = e.target.value;
      if (d.local !== "host") drawBody();
    }
    if (e.target.id === "scrub") setTime(e.target.value);
    if (d.note) {
      const c = S.cases.find(c => c.id === d.note);
      if (c) {
        c.note = e.target.value.slice(0, 4000);
        save();
      }
    }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    const d = t.dataset;
    if (d.local === "how") {
      pick(t.value);
      return;
    }
    if (t.id === "win") {
      S.win = +t.value;
      live();
      change();
    } else if (t.id === "skyday" && /^\d{4}-\d\d-\d\d$/.test(t.value)) {
      gl.sky.day = t.value;
      gl.sky.back = null;
      gl.satellite();
      drawLayers();
    } else if (d.layer) layer(d.layer);
    else if (d.cat) {
      S.cats = t.checked ? [...S.cats, d.cat] : S.cats.filter(x => x !== d.cat);
      change();
    } else if (d.set === "shade") set("shade", t.value);
    else if (d.set === "only" || d.set === "split") set(d.set, t.checked);
    else if (d.local === "watchOnly") {
      local.watchOnly = t.checked;
      drawBody();
    }
  });
  document.addEventListener("submit", async e => {
    e.preventDefault();
    if (e.target.id === "placeform") return void $(".towns button")?.click(); // Enter takes the first match
    if (e.target.id !== "check" || D.checking) return;
    const host = (local.host || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/[/?#:].*$/, "")
      .toLowerCase();
    if (!host) return;
    D.checking = true;
    D.checkMsg = `Asking 30 countries for ${host}.`;
    paint();
    try {
      const rows =
        (await checkSite(host, r => {
          D.check = r;
          paint();
        })) ||
        D.check ||
        [];
      const ok = rows.filter(r => r.state === "ok").length;
      const bad = rows.filter(r => r.state !== "ok").map(r => r.name);
      D.checkMsg = `${host} answered in ${ok} of ${rows.length} places.${bad.length ? " No good answer from " + bad.slice(0, 8).join("; ") + "." : ""}`;
    } catch (x) {
      D.checkMsg =
        x.message === "Failed to fetch" ? "The checking service can't be reached. Try again in a minute." : x.message;
    }
    D.checking = false;
    paint();
  });
  document.addEventListener("keydown", e => {
    if (document.documentElement.classList.contains("splashing")) return; // any key skips the opening, and does nothing else
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch();
      }
      return;
    }
    const typing =
      /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox";
    if (e.target.closest?.("[data-open]") && e.target.tagName !== "BUTTON" && e.key === "Enter")
      openIt(e.target.closest("[data-open]").dataset.open);
    if (e.key === "Escape" && !$("#dlg").open) {
      if (!$("#layers").hidden) {
        toggleLayers(false);
        $("#layersbtn").focus();
      } else if (details.ref) details.openRef(null);
    }
    if (typing || e.altKey || $("#dlg").open) return;
    if (e.key === "/") {
      e.preventDefault();
      focusSearch();
    } else if (e.key === "[") {
      S.panel = !S.panel;
      change();
    } else if (e.key === "l") DO.layers();
    else if (e.key === "r") DO.regions();
    else if (/^[1-7]$/.test(e.key)) {
      const k = Object.keys(SECTIONS)[e.key - 1];
      if (k !== S.section || !S.panel) section(k);
    }
  });
  $("#fold").onclick = () => {
    if (gl.phone()) sheet(document.body.dataset.sheet === "peek" ? "half" : "peek");
    else {
      S.panel = !S.panel;
      change();
    }
  };
  $("#layersbtn").onclick = () => toggleLayers();
  $("#zin").onclick = () => gl.map?.zoomIn();
  $("#zout").onclick = () => gl.map?.zoomOut();
  $("#health").onclick = DO.health;
  $("#about").onclick = () => dialog("About " + NAME, about());
  $("#alerts").onclick = async () => {
    await toggleAlerts();
    change();
  };
  draggable();
}
