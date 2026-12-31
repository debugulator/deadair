// Everything a tap, key or search result can do.
import { SECTIONS, SHADES, PRESETS, CATS, WATCHSETS } from "../config.js";
import { S, D, T, HEALTH, save, emit, cleanPlace } from "../core/state.js";
import { html } from "../core/html.js";
import { ago, plural } from "../core/time.js";
import { loadRegional } from "../feeds/local.js";
import { locate } from "../feeds/here.js";
import { nearCc, townNear } from "../core/geo.js";
import { sitrep } from "../intel/report.js";
import * as gl from "./map.js";
import * as details from "./details.js";
import { local } from "./sections/shared.js";
import { play, live } from "./strip.js";
import { dialog, toast, copy } from "./dialogs.js";
import { drawLayers, toggleLayers } from "./layers.js";
import { explain, withRegions } from "./explainer.js";
import { sheet } from "./sheet.js";
import { splash } from "./splash.js";
import { paint, isLive } from "./paint.js";

const $ = s => document.querySelector(s);
const { phone } = gl;
/** Save the settings and redraw. */
export function change(redrawLayers = true) {
  save();
  document.body.classList.toggle("no-panel", !S.panel);
  const wide = S.section === "digest"; // the digest covers the map, and becomes the main part of the page
  document.body.classList.toggle("wide", wide);
  if (wide) $("#work").setAttribute("role", "main");
  else $("#work").removeAttribute("role");
  const f = $("#fold");
  f.setAttribute("aria-label", S.panel ? "Hide this panel" : "Show this panel");
  f.setAttribute("aria-expanded", S.panel);
  $("#alerts").setAttribute("aria-pressed", S.alerts);
  for (const b of $("#by").children) b.setAttribute("aria-pressed", String(S.split) === b.dataset.val);
  if (redrawLayers && !$("#layers").hidden) drawLayers();
  paint();
  emit("view");
}
/** Switch section, or fold the panel when the current one is chosen again. */
export function section(k, tab) {
  if (!Object.hasOwn(SECTIONS, k)) return;
  if (k === S.section && k !== "digest" && !tab && !phone() && S.panel && !details.ref) S.panel = false;
  else {
    S.section = k;
    S.panel = true;
  }
  if (tab && S.tabs[k] !== undefined) S.tabs[k] = tab;
  if (phone()) {
    details.openRef(null);
    if (document.body.dataset.sheet === "peek") sheet("half");
  }
  if (k === "digest" && T.at) live(); // it's always about the past day
  $("#body").scrollTop = 0;
  change();
}
/** Remember the place that "Near you" is about, or forget it with null. */
function settle(p) {
  S.place = cleanPlace(p);
  Object.assign(local, { place: "", placing: false, locating: false, placeMsg: "" });
  $("#body").scrollTop = 0;
  change();
}
/** Leave the digest, for anything that only makes sense on the map. */
const showMap = () => S.section === "digest" && section("overview");
/** Show something in the details panel, such as "country:CU". */
export function openIt(r) {
  if (!r) return details.openRef(null);
  if (details.openRef(r)) {
    if (phone()) sheet("half");
    toggleLayers(false);
    $("#insp").focus({ preventScroll: true });
  }
}
export const layer = k => {
  S.layers = S.layers.includes(k) ? S.layers.filter(x => x !== k) : [...S.layers, k];
  if (["heat", "lights", "photo"].includes(k)) gl.satellite();
  if (k === "radar") gl.radar();
  change();
};

/** What each data-do button does. */
export const DO = {
  jump: id => {
    const to = document.getElementById(id);
    to?.scrollIntoView(); // straight there: a feed arriving during a slow scroll would stop it short
    to?.focus({ preventScroll: true });
  },
  close: () => {
    details.openRef(null);
  },
  shut: () => $("#dlg").close(),
  intro: () => {
    $("#dlg").close();
    splash(isLive, true);
  },
  layers: () => {
    showMap();
    toggleLayers();
  },
  how: ref => explain(ref || (/^(country|region):/.test(details.ref || "") ? details.ref : "")),
  "how-regions": withRegions,
  play,
  live,
  watch: cc => {
    const on = S.watch.includes(cc);
    S.watch = on ? S.watch.filter(x => x !== cc) : [...S.watch, cc];
    toast(on ? "Removed from your watchlist" : "Added to your watchlist");
    change();
  },
  watchset: v => {
    const l = v === "top" ? D.ratings.slice(0, 5).map(r => r.cc) : WATCHSETS[+v]?.cc || [];
    S.watch = [...new Set([...S.watch, ...l])];
    toast("Watchlist updated");
    change();
  },
  "unwatch-all": () => {
    S.watch = [];
    change();
  },
  save: () => {
    const r = details.ref;
    const v = details.find(r);
    if (!v) return;
    const had = S.cases.some(c => c.id === r);
    S.cases = had
      ? S.cases.filter(c => c.id !== r)
      : [
          {
            id: r,
            title: v.title,
            place: v.save?.place || "",
            url: v.save?.url || "",
            time: v.save?.time || null,
            note: "",
            saved: Date.now(),
          },
          ...S.cases,
        ].slice(0, 200);
    toast(had ? "Removed from your case file" : "Saved to your case file");
    change();
  },
  placing: () => {
    local.placing = true;
    loadRegional().catch(() => {}); // so towns with the same name can be told apart
    change();
    $("#place")?.focus();
  },
  unplace: () => settle(null),
  place: v => {
    const [lat, lon, cc, name] = JSON.parse(v);
    settle({ lat: +lat.toFixed(2), lon: +lon.toFixed(2), cc, name });
  },
  locate: async () => {
    Object.assign(local, { locating: true, placeMsg: "" });
    paint();
    try {
      const at = await locate();
      settle({ ...at, cc: nearCc(at.lon, at.lat), name: townNear(at)?.name || "your location", found: true });
    } catch (e) {
      Object.assign(local, { locating: false, placeMsg: e.message });
      paint();
    }
  },
  share: () => copy(location.href, "Link copied"),
  "case-drop": id => {
    S.cases = S.cases.filter(c => c.id !== id);
    change();
  },
  "case-clear": () => {
    if (confirm("Remove everything from your case file? This can't be undone.")) {
      S.cases = [];
      change();
    }
  },
  "report-copy": () => copy(sitrep(), "Report copied"),
  "report-save": () => {
    const a = document.createElement("a");
    const u = URL.createObjectURL(new Blob([sitrep()], { type: "text/markdown" }));
    a.href = u;
    a.download = `situation-report-${gl.iso(Date.now())}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
    toast("Report downloaded");
  },
  preset: p => {
    const v = PRESETS[p];
    if (!v) return;
    showMap();
    S.cats = [...v.cats];
    S.layers = [...v.layers];
    S.shade = v.shade;
    gl.satellite();
    gl.radar();
    change();
    toast(p + " view");
  },
  "cats-all": () => {
    S.cats = S.cats.length === Object.keys(CATS).length ? [] : Object.keys(CATS);
    change();
  },
  regions: () => {
    showMap();
    split(!S.split);
    change();
    toast(S.split ? "Countries are split into regions" : "Showing whole countries");
  },
  skyweek: () => {
    const s = gl.sky;
    if (s.back) {
      s.day = s.back;
      s.back = null;
    } else {
      s.back = s.day;
      s.day = gl.iso(Date.parse(s.day) - 7 * 864e5);
    }
    gl.satellite();
    drawLayers();
  },
  clearcheck: () => {
    D.check = null;
    D.checkMsg = "";
    paint();
  },
  health: () =>
    dialog(
      "Feed status",
      html`<table class="tbl">
        ${Object.values(HEALTH).map(
          h =>
            html`<tr>
              <td>${h.name}</td>
              <td class="${h.state === "bad" || h.odd ? "bad" : ""}">
                ${h.odd ? `${h.odd}, ${ago(h.at)}` : h.state === "good" ? `Updated ${ago(h.at)}${h.n ? `, ${plural(h.n, "item")}` : ""}` : h.state === "wait" ? "Connecting" : (h.why || "Not answering") + (h.at ? `, last updated ${ago(h.at)}` : "")}
              </td>
            </tr>`,
        )}
      </table>`,
    ),
};
/** Do what a button or search result says. */
export const run = d => {
  if (d.open) openIt(d.open);
  else if (d.goto) {
    const [k, t] = d.goto.split(":");
    if (d.q) local.q = d.q;
    section(k, t);
    if (S.section !== k) section(k, t);
  } else if (d.layer) {
    showMap();
    layer(d.layer);
  } else if (d.fly) {
    showMap();
    const [lon, lat, z] = d.fly.split(",").map(Number);
    gl.fly({ lon, lat }, z);
  } else if (d.do && Object.hasOwn(DO, d.do)) DO[d.do](d.val);
};
/** Turn the regional breakdown on or off, fetching its data the first time. */
export function split(on) {
  S.split = !!on;
  if (on)
    loadRegional().catch(e => {
      S.split = false;
      toast("Regions can't be loaded right now");
      console.debug(e);
      change();
    });
}
/** Change one setting. */
export function set(path, v) {
  if (path === "sev") S.sev = +v;
  else if (path === "shade" && Object.hasOwn(SHADES, v)) S.shade = v;
  else if (path === "only") S.only = v;
  else if (path === "split") {
    const want = v === true || v === "true";
    if (want === S.split) return;
    split(want);
  } else if (path.startsWith("tabs.")) {
    S.tabs[path.slice(5)] = v;
    $("#body").scrollTop = 0;
  }
  change();
}
