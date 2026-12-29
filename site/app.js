// Starts everything: loads map data, runs the feeds, and turns taps and keys into actions.
import { NAME, SECTIONS, LAYERS, SHADES, PRESETS, CATS, SEV, WATCHSETS } from "./config.js";
import { S, D, T, HEALTH, feed, save, store, on, emit, now } from "./core/state.js";
import { html, render } from "./core/html.js";
import { ago } from "./core/time.js";
import * as geo from "./core/geo.js";
import * as src from "./feeds/sources.js";
import * as net from "./feeds/network.js";
import { loadRegional, blueprint, travel } from "./feeds/local.js";
import * as an from "./intel/analysis.js";
import * as rel from "./intel/relations.js";
import { pressure, SIGNS } from "./intel/home.js";
import { lasting } from "./intel/blueprint.js";
import { stories, breaking, lit } from "./intel/stories.js";
import { warningsFor } from "./intel/travel.js";
import { rateRegions } from "./intel/regional.js";
import { sitrep } from "./intel/report.js";
import * as gl from "./ui/map.js";
import { SECTION, local, title } from "./ui/sections.js";
import * as details from "./ui/details.js";
import { drawStrip, setTime, play, live } from "./ui/strip.js";
import { initSearch, focusSearch } from "./ui/search.js";
import { glyph } from "./ui/parts.js";
import { about } from "./ui/about.js";
import { splash, clear } from "./ui/splash.js";
import * as rules from "./ui/how.js";
import { emergencies, canadaWeather, bcEvacuations } from "./feeds/emergencies.js";
import { groupReports, eventOf } from "./intel/incidents.js";

const $ = s => document.querySelector(s);
const say = t => ($("#live").textContent = t);
document.title = document.title.replace(/^[^:]+/, NAME);
$("#name").textContent = NAME;
// Pages can be framed by other sites because the host can't send a header to stop it. Refuse to run if that happens.
if (window.top !== window.self) {
  document.body.textContent = "Open this page directly to use it.";
  throw new Error("framed");
}

/* ---------- Working out what the feeds mean ---------- */
let due = 0;
const later = () => {
  if (!due)
    due = setTimeout(() => {
      due = 0;
      think();
      paint();
    }, 150);
};
function think() {
  D.events = src.mergeEvents(
    [
      D.feeds.usgs,
      D.feeds.gdacs,
      D.feeds.eonet,
      D.feeds.nws,
      D.feeds.eccc,
      D.feeds.bc,
      D.feeds.who,
      D.feeds.declared,
      groupReports([...D.reports.news, ...D.reports.wiki], D.wars),
    ].map(x => x || []),
  );
  const told = new Set();
  const outages = [...D.reports.news, ...D.reports.wiki]
    .filter(r => r.kind === "outage" && r.place && !told.has(r.text) && told.add(r.text))
    .map(r => ({
      ...r.place,
      cat: "outage",
      sev: 2,
      title: r.text,
      place: r.place.name,
      time: r.time,
      dayOnly: r.dayOnly,
      url: r.url,
      outlet: r.outlet,
    }));
  D.quiet = net.quietSpots(D, D.events, outages);
  D.stories = stories(D.reports.news, { events: D.events, shared: D.shared });
  judge();
}
function judge() {
  const t = now();
  D.ratings = an.rate(D, t);
  D.regional = rateRegions(D, t);
  D.links = rel.links([...D.reports.wiki, ...D.reports.news], t, 7, eventOf(D.events));
  D.activity = rel.activity(D.links, D.markets);
  D.home = pressure([...D.reports.wiki, ...D.reports.news], D.quiet, t, 14, false, lasting(D.blueprint));
  D.near = an.plantsAtRisk(D.plants, D.events, D.quiet, t);
  D.chokes = an.chokepoints(D.events, D.markets, t);
  D.brief = an.brief(D, t);
}

/* ---------- Drawing ---------- */
/** Redraw without losing the reader's place or what they're typing. */
function keep(el, fn) {
  const a = document.activeElement;
  const inside = a && el.contains(a);
  const id = inside && (a.id ? "#" + a.id : a.dataset.note ? `[data-note="${CSS.escape(a.dataset.note)}"]` : null);
  const sel = inside && "selectionStart" in a ? [a.selectionStart, a.selectionEnd] : null;
  const top = el.scrollTop;
  if (!fn()) return;
  el.scrollTop = top;
  const b = id && el.querySelector(id);
  if (b) {
    b.focus({ preventScroll: true });
    if (sel && sel[0] != null)
      try {
        b.setSelectionRange(...sel);
      } catch {
        /* not a text box */
      }
  }
}
function drawNav() {
  const quiet = D.quiet.filter(q => !q.known).length;
  render(
    $("#nav"),
    html`${Object.entries(SECTIONS).map(
      ([k, s]) =>
        html`<button
          data-section="${k}"
          class="${k === "cases" ? "desk" : ""}"
          ${k === S.section ? html`aria-current="page"` : ""}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${s.icon}" /></svg
          ><span>${s.name}</span
          >${k === "network" && quiet ? html`<b>${quiet}<span class="sr"> quiet spots</span></b>` : k === "cases" && S.cases.length ? html`<b class="calm">${S.cases.length}<span class="sr"> saved</span></b>` : ""}
        </button>`,
    )}`,
  );
}
function drawBody() {
  $("#worktitle").textContent = title();
  keep($("#body"), () => render($("#body"), html`<div class="s-${S.section}">${SECTION[S.section]()}</div>`));
}
function drawLayers() {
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
        ${["events", "quiet", "links", "chokes", "plants", "places"].map(L)}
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
                      value="${gl.sky.day}"
                      min="${gl.iso(Date.now() - 90 * 864e5)}"
                      max="${gl.iso(Date.now())}" /></label
                  ><button class="btn" data-do="skyweek">
                    ${gl.sky.back ? "Back to " + gl.sky.back : "Compare a week earlier"}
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
function drawLogo() {
  const on = isLive();
  const icon = $("link[rel=icon]");
  const file = on ? "icon-live.svg" : "icon.svg";
  $(".logo").classList.toggle("live", on);
  if (icon.getAttribute("href") !== file) icon.href = file;
}
function paint() {
  drawLogo();
  drawNav();
  drawBody();
  details.draw();
  drawStrip();
  gl.paintMap();
  explained();
}

/* ---------- Actions ---------- */
const phone = gl.phone;
const sheet = s => {
  document.body.dataset.sheet = s;
  document.body.style.removeProperty("--sheet");
};
function change(redrawLayers = true) {
  save();
  document.body.classList.toggle("no-panel", !S.panel);
  const f = $("#fold");
  f.setAttribute("aria-label", S.panel ? "Hide this panel" : "Show this panel");
  f.setAttribute("aria-expanded", S.panel);
  $("#alerts").setAttribute("aria-pressed", S.alerts);
  for (const b of $("#by").children) b.setAttribute("aria-pressed", String(S.split) === b.dataset.val);
  if (redrawLayers && !$("#layers").hidden) drawLayers();
  paint();
}
function section(k, tab) {
  if (!Object.hasOwn(SECTIONS, k)) return;
  if (k === S.section && !tab && !phone() && S.panel && !details.ref) S.panel = false;
  else {
    S.section = k;
    S.panel = true;
  }
  if (tab && S.tabs[k] !== undefined) S.tabs[k] = tab;
  if (phone()) {
    details.openRef(null);
    if (document.body.dataset.sheet === "peek") sheet("half");
  }
  $("#body").scrollTop = 0;
  change();
}
function toggleLayers(show = $("#layers").hidden) {
  $("#layers").hidden = !show;
  $("#layersbtn").setAttribute("aria-expanded", show);
  document.body.classList.toggle("layering", show);
  if (show) {
    drawLayers();
    $("#layers").querySelector("button").focus();
  }
}
function openIt(r) {
  if (!r) return details.openRef(null);
  if (details.openRef(r)) {
    if (phone()) sheet("half");
    toggleLayers(false);
    $("#insp").focus({ preventScroll: true });
  }
}
function dialog(t, body) {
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
/** The page on how ratings work. ref picks the country or region used as the example. */
let example = "";
const explained = () => {
  if (!$("#dlg").open || !$("#howeg")) return;
  if (document.activeElement?.dataset.local !== "how") render($("#howpick"), rules.picker(example));
  render($("#howeg"), rules.example(example));
};
function explain(ref) {
  example = ref || rules.subject()?.ref || "";
  dialog("How ratings work", rules.how());
  if (example.startsWith("region:") && !D.regional.length) DO["how-regions"]();
  else explained();
  $("#dlg").scrollTop = 0;
}
let toastT;
function toast(t) {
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
const copy = async (t, done) => {
  try {
    await navigator.clipboard.writeText(t);
    toast(done);
  } catch {
    dialog("Copy this", html`<textarea class="copy" rows="12" readonly>${t}</textarea>`);
  }
};
const layer = k => {
  S.layers = S.layers.includes(k) ? S.layers.filter(x => x !== k) : [...S.layers, k];
  if (["heat", "lights", "photo"].includes(k)) gl.satellite();
  if (k === "radar") gl.radar();
  change();
};

const DO = {
  close: () => {
    details.openRef(null);
  },
  shut: () => $("#dlg").close(),
  intro: () => {
    $("#dlg").close();
    splash(isLive, true);
  },
  layers: () => toggleLayers(),
  how: ref => explain(ref || (/^(country|region):/.test(details.ref || "") ? details.ref : "")),
  "how-regions": () =>
    loadRegional().then(
      () => {
        judge();
        explained();
      },
      () => toast("Regions can't be loaded right now"),
    ),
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
              <td class="${h.state === "bad" ? "bad" : ""}">
                ${h.state === "good" ? "Updated " + ago(h.at) : h.state === "wait" ? "Connecting" : (h.why || "Not answering") + (h.at ? `, last updated ${ago(h.at)}` : "")}
              </td>
            </tr>`,
        )}
      </table>`,
    ),
};
const run = d => {
  if (d.open) openIt(d.open);
  else if (d.goto) {
    const [k, t] = d.goto.split(":");
    if (d.q) local.q = d.q;
    section(k, t);
    if (S.section !== k) section(k, t);
  } else if (d.layer) layer(d.layer);
  else if (d.fly) {
    const [lon, lat, z] = d.fly.split(",").map(Number);
    gl.fly({ lon, lat }, z);
  } else if (d.do && Object.hasOwn(DO, d.do)) DO[d.do](d.val);
};
/** Turn the regional breakdown on or off, fetching its data the first time. */
function split(on) {
  S.split = !!on;
  if (on)
    loadRegional().catch(e => {
      S.split = false;
      toast("Regions can't be loaded right now");
      console.debug(e);
      change();
    });
}
function set(path, v) {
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
  if (d.local === "q" || d.local === "host") {
    local[d.local] = e.target.value;
    if (d.local === "q") drawBody();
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
    example = t.value;
    render($("#howeg"), rules.example(example));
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
      (await net.checkSite(host, r => {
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
  } else if (e.key === "l") toggleLayers();
  else if (e.key === "r") DO.regions();
  else if (/^[1-6]$/.test(e.key)) {
    const k = Object.keys(SECTIONS)[e.key - 1];
    if (k !== S.section || !S.panel) section(k);
  }
});
$("#fold").onclick = () => {
  if (phone()) sheet(document.body.dataset.sheet === "peek" ? "half" : "peek");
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
  if (!S.alerts) {
    if (!("Notification" in window))
      return dialog(
        "Alerts aren't available here",
        html`<p>
          This browser can't show notifications from web pages. On an iPhone, use Share, then Add to Home Screen, and
          open it from there.
        </p>`,
      );
    if ((await Notification.requestPermission()) !== "granted")
      return dialog(
        "Notifications are blocked",
        html`<p>Allow notifications for this site in your browser settings, then try again.</p>`,
      );
  }
  S.alerts = !S.alerts;
  change();
  if (S.alerts)
    dialog(
      "Alerts are on",
      html`<p>
          You'll hear about breaking stories once four newsrooms have them, severe events, earthquakes of magnitude 6.5
          or more, and places where two separate signs of an outage appear together.
        </p>
        <p>
          For countries on your watchlist, you'll also hear when the rating jumps 10 points, its government shows a new
          warning sign at home, the UK travel warning changes, or somewhere goes quiet online.
        </p>
        <p>Keep this page open. Alerts stop when it's closed.</p>`,
    );
  else toast("Alerts are off");
};
// Phone: drag the sheet by its handle.
{
  let from = null;
  for (const h of ["#workhead", "#insp"])
    $(h).addEventListener("pointerdown", e => {
      if (!phone() || !e.target.closest(".workhead,.ihead") || e.target.closest("button")) return;
      from = { y: e.clientY, h: $(details.ref ? "#insp" : "#work").offsetHeight, id: e.pointerId, moved: 0 };
    });
  addEventListener("pointermove", e => {
    if (!from || e.pointerId !== from.id) return;
    from.moved = e.clientY - from.y;
    if (Math.abs(from.moved) > 4) {
      document.body.classList.add("dragging");
      document.body.style.setProperty("--sheet", Math.max(60, Math.min(innerHeight - 116, from.h - from.moved)) + "px");
    }
  });
  const end = () => {
    if (!from) return;
    const h = from.h - from.moved;
    const m = Math.abs(from.moved);
    from = null;
    document.body.classList.remove("dragging");
    if (m > 4) sheet(h < innerHeight * 0.24 ? "peek" : h < innerHeight * 0.64 ? "half" : "full");
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

/* ---------- Links to a particular view ---------- */
let pending = null;
let askHow = null;
const readHash = () => {
  let h = "";
  try {
    h = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* broken link */
  }
  const m = h.match(/^how(?::(country:[A-Z]{2}|region:[^:]{1,40}))?$/);
  if (m) askHow = { r: m[1] || "", until: Date.now() + 20000 };
  else if (h.startsWith("s:") && Object.hasOwn(SECTIONS, h.slice(2))) {
    S.section = h.slice(2);
    S.panel = true;
  } else if (/^(country|region|plan|soe|story|event|quiet|node|plant|choke|link|g):.{1,300}$/.test(h))
    pending = { r: h, until: Date.now() + 60000 };
};
const tryPending = () => {
  if (askHow !== null && (D.ratings.length > 5 || Date.now() > askHow.until)) {
    const r = askHow.r;
    askHow = null;
    explain(r);
  }
  if (!pending) return;
  if (details.openRef(pending.r) || Date.now() > pending.until) pending = null;
};
on("route", () => {
  if (!pending)
    history.replaceState(
      null,
      "",
      details.ref ? "#" + encodeURIComponent(details.ref) : location.pathname + location.search,
    );
});
addEventListener("hashchange", () => {
  readHash();
  tryPending();
  change();
});

/* ---------- Alerts ---------- */
const known = new Set();
const was = new Map();
let primed = false;
function alerts() {
  if (T.at) return;
  const news = [];
  const add = (id, t, body, o, color, r) => {
    if (known.has(id)) return;
    known.add(id);
    if (primed) news.push({ id, t, body, o, color, r });
  };
  for (const e of D.events)
    if ((e.sev === 3 || e.mag >= 6.5) && !e.ongoing && !e.dayOnly && Date.now() - e.time < 36e5)
      add(e.id, e.title, e.place, e, SEV[e.sev].color, "event:" + e.id);
    else known.add(e.id);
  for (const q of D.quiet)
    if (!q.known && (q.kinds > 1 || S.watch.includes(q.cc)))
      add(q.id, q.name + " has gone quiet", q.signals.map(s => s.says).join(". "), q, "#b79bff", "quiet:" + q.id);
  for (const s of breaking(D.stories)) {
    const told = s.items.some(i => known.has(i.url));
    s.items.forEach(i => known.add(i.url));
    if (!told)
      add(
        "story:" + s.id,
        "Breaking: " + s.title,
        `${s.outlets.length} newsrooms: ${s.outlets.slice(0, 5).join(", ")}`,
        s.place,
        "#6fb1e4",
        "story:" + s.id,
      );
  }
  for (const cc of S.watch) {
    const r = D.ratings.find(x => x.cc === cc);
    const c = geo.ctry.get(cc);
    const a = D.advice[cc];
    const old = was.get(cc);
    if (!c) continue;
    if (r && (old === undefined || r.score < old)) was.set(cc, r.score);
    else if (r && r.score >= old + 10) {
      was.set(cc, r.score);
      add(
        `rate:${cc}:${r.score}`,
        `${c.name}'s risk rating is up ${r.score - old} points`,
        `Now ${r.score} of 100. ${r.parts[0].why[0]}`,
        c,
        r.level.color,
        "country:" + cc,
      );
    }
    for (const k of D.home.find(x => x.cc === cc)?.kinds || [])
      add(
        `home:${cc}:${k}`,
        `New warning sign in ${c.name}: ${SIGNS[k].name.toLowerCase()}`,
        D.home.find(x => x.cc === cc).signs[k][0].text,
        c,
        "#ff9d3d",
        "country:" + cc,
      );
    for (const w of warningsFor(cc, D))
      if (w.by !== "UK Foreign Office" && w.pts && !w.old && Date.now() - w.changed < 3 * 864e5)
        add(
          `advice:${cc}:${w.by}:${w.changed}`,
          `${w.by} travel warning updated: ${c.name}`,
          w.words,
          c,
          "#ff9d3d",
          "country:" + cc,
        );
    if (a?.changed)
      add(`advice:${cc}:${a.changed}`, `UK travel warning changed: ${c.name}`, a.note, c, "#ff9d3d", "country:" + cc);
  }
  for (const n of news.slice(0, 5)) {
    say(`${n.t}. ${n.body}`);
    if (n.o) gl.pulse(n.o, n.color);
    if (S.alerts && globalThis.Notification?.permission === "granted") notify(n);
  }
}
async function notify(n) {
  const o = {
    body: String(n.body).slice(0, 240),
    tag: n.id,
    icon: "icon-192.png",
    data: { hash: "#" + encodeURIComponent(n.r) },
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return await reg.showNotification(n.t, o);
    const x = new Notification(n.t, o);
    x.onclick = () => {
      focus();
      openIt(n.r);
      x.close();
    };
  } catch (e) {
    console.debug("notification", e);
  }
}

/* ---------- Feeds ---------- */
function start() {
  for (const f of src.EVENT_FEEDS)
    feed(f.id, f.name, f.every, async () => {
      const r = await f.run(part => {
        D.reports.wiki = part;
        later();
      });
      f.reports ? (D.reports.wiki = r) : (D.feeds[f.id] = r);
    });
  HEALTH.news = { name: "Live headlines (Bluesky)", state: "wait" };
  const news = () =>
    src
      .headlines(
        (items, fresh) => {
          const seen = new Set(D.reports.news.map(n => n.url));
          for (const i of items)
            if (!seen.has(i.url)) {
              seen.add(i.url);
              i.isNew = fresh;
              D.reports.news.push(i);
            }
          if (D.reports.news.length > 1600)
            D.reports.news = D.reports.news.sort((a, b) => b.time - a.time).slice(0, 1300);
          later();
        },
        up => {
          Object.assign(HEALTH.news, {
            state: up ? "good" : "bad",
            at: up ? Date.now() : HEALTH.news.at,
            why: up ? "" : "connection dropped, reconnecting",
          });
          emit("health");
        },
      )
      .catch(e => {
        Object.assign(HEALTH.news, { state: "bad", why: e.message });
        emit("health");
        setTimeout(news, 60000);
      });
  news();
  feed("wars", "Deadliest conflicts (Wikipedia)", 43200, async () => {
    await new Promise(f => setTimeout(f, 2500));
    D.wars = await src.wars();
  });
  feed("ioda", "Internet outage detection (IODA)", 300, async () => {
    D.drops = await net.ioda();
  });
  feed("cloudflare", "Cloudflare locations", 120, async () => {
    D.pops = await net.cloudflare();
  });
  feed(
    "clouds",
    "Cloud region checks",
    300,
    async () => {
      const first = !D.regions.length;
      const r = await net.clouds(x => {
        if (first && x.state !== "down") {
          D.regions = [...D.regions, x];
          later();
        }
      });
      D.regions = r.rows;
      D.offline = r.offline;
      if (r.offline) throw new Error("your own connection looks unreliable");
    },
    false,
  );
  feed(
    "markets",
    "Betting odds (Polymarket)",
    600,
    async () => {
      D.markets = await src.markets();
    },
    false,
  );
  feed(
    "advice",
    "UK travel warnings",
    1800,
    async () => {
      const list = await src.adviceIndex();
      const cache = store.get("advice", {});
      for (const cc in list) {
        const c = cache[cc];
        if (c && c.changed === list[cc].changed && Number.isInteger(c.level) && Array.isArray(c.words))
          Object.assign(list[cc], { level: c.level, words: c.words.map(String).slice(0, 4) });
      }
      D.advice = list;
      later();
      // The list says when a page changed, not the warning itself. Fetch those a few at a time, most relevant first, and only when they've changed.
      const hot = new Set([...S.watch, ...D.ratings.map(r => r.cc)]);
      const todo = Object.values(list)
        .filter(a => a.level === undefined)
        .sort((a, b) => hot.has(b.cc) - hot.has(a.cc) || b.changed - a.changed);
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let a; (a = todo.shift());) {
            try {
              Object.assign(a, await src.adviceFor(a.slug));
            } catch {
              continue;
            }
            if (todo.length % 12 === 0) later();
          }
        }),
      );
      store.set(
        "advice",
        Object.fromEntries(
          Object.values(list)
            .filter(a => a.level !== undefined)
            .map(a => [a.cc, { changed: a.changed, level: a.level, words: a.words }]),
        ),
      );
    },
    false,
  );
  feed(
    "travel",
    "US and Canadian travel warnings",
    3600,
    async () => {
      D.travel = await travel();
    },
    false,
  );
  feed(
    "declared",
    "States of emergency (US and Canada)",
    1800,
    async () => {
      D.feeds.declared = await emergencies();
    },
    false,
  );
  feed("eccc", "Environment Canada warnings", 300, async () => {
    D.feeds.eccc = await canadaWeather();
  });
  feed(
    "bc",
    "BC evacuation orders",
    900,
    async () => {
      D.feeds.bc = await bcEvacuations();
    },
    false,
  );
  feed(
    "shared",
    "News shared on Mastodon",
    600,
    async () => {
      D.shared = await src.shared();
    },
    false,
  );
  feed(
    "trends",
    "Trending topics (Bluesky)",
    600,
    async () => {
      D.trends = await src.trends();
    },
    false,
  );
  feed(
    "official",
    "Cloud providers' own status pages",
    300,
    async () => {
      D.official = await net.official();
      if (Object.values(D.official).every(o => !o.readable)) throw new Error("no status page answered");
    },
    false,
  );
  feed(
    "rising",
    "Wikipedia reading spikes",
    21600,
    async () => {
      D.rising = await src.rising();
    },
    false,
  );
  feed(
    "pizza",
    "Pentagon pizza chatter (Bluesky)",
    1800,
    async () => {
      D.pizza = await src.pizza();
    },
    false,
  );
  feed(
    "chatter",
    "Posting rates (Bluesky)",
    300,
    async () => {
      const rates = await src.chatter();
      const hist = store.get("chatter", {});
      for (const [t, rate] of Object.entries(rates)) {
        const h = Array.isArray(hist[t]) ? hist[t].filter(Number.isFinite) : [];
        const s = [...h].sort((a, b) => a - b);
        const mid = s[s.length >> 1];
        D.chat[t] = { rate, ratio: h.length >= 6 && mid ? rate / mid : 0 };
        h.push(+rate.toFixed(3));
        hist[t] = h.slice(-288);
      }
      store.set("chatter", hist);
    },
    false,
  );
  feed("services", "Service status pages", 300, async () => {
    D.services = await net.services();
    D.infocon = await net.infocon().catch(() => null);
  });
  feed("space", "Space weather (NOAA)", 900, async () => {
    D.space = await src.spaceWeather();
  });
  feed("radar", "Rain radar (RainViewer)", 600, async () => {
    D.radar = await src.radar();
    if (S.layers.includes("radar")) gl.radar();
  });
  feed(
    "blueprint",
    "Project 2025 trackers",
    21600,
    async () => {
      D.blueprint = await blueprint();
    },
    false,
  );
  if (S.split) split(true);
  setInterval(later, 30000);
  setInterval(alerts, 5000);
  setTimeout(() => (primed = true), 45000);
}
on("data", () => {
  later();
  setTimeout(tryPending, 200);
});
on("time", () => {
  judge();
  paint();
});
on("health", () => {
  const h = Object.values(HEALTH);
  const bad = h.filter(x => x.state === "bad").length;
  const wait = h.filter(x => x.state === "wait").length;
  const ok = h.length - bad - wait;
  $(".lamp").className = "lamp " + (bad > h.length / 2 ? "bad" : bad ? "part" : wait ? "" : "good");
  $("#health span").textContent = `${ok} of ${h.length} feeds`;
  $("#health").setAttribute("aria-label", `${ok} of ${h.length} feeds live. Show status`);
});

const isLive = () => !T.at && lit(D.stories);
splash(isLive);
initSearch(run);
readHash();
change();
try {
  await geo.loadGeo();
  D.plants = (await fetch("data/nuclear.json").then(r => r.json())).map(([name, cc, lon, lat, mw], i) => ({
    id: `${cc}-${geo.norm(name).replace(/ /g, "-") || i}`,
    name,
    cc,
    lon,
    lat,
    mw,
  }));
  // The map needs 3D graphics. Without them, everything else still works.
  try {
    gl.makeMap(r => openIt(r));
  } catch (e) {
    console.debug("map", e);
    document.body.classList.add("no-map");
    render(
      $("#map"),
      html`<p class="nomap">
        <strong>This browser can't draw the map.</strong> Everything on it is also in the lists. To see it, turn on
        hardware acceleration or try another browser.
      </p>`,
    );
  }
  start();
  think();
  paint();
} catch (e) {
  console.error(e);
  clear();
  render($("#body"), html`<p class="empty">The page couldn't start: ${e.message}. Reload the page to try again.</p>`);
}
navigator.serviceWorker?.register("sw.js").catch(e => console.debug("offline support", e));
navigator.serviceWorker?.addEventListener("message", e => {
  if (typeof e.data?.hash === "string") location.hash = e.data.hash;
});
