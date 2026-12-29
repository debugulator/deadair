import { Map as GLMap, NavigationControl, AttributionControl, Popup, Marker } from "./vendor/maplibre-gl.mjs";
import { NAME, CATS, SEV } from "./config.js";
import * as geo from "./geo.js";
import * as src from "./sources.js";
import * as net from "./network.js";
import * as an from "./analysis.js";

const $ = s => document.querySelector(s), { store } = net;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const href = u => /^https?:\/\//i.test(u || "") ? esc(u) : "#";
const glyph = c => `<svg class="g${CATS[c].fill ? " f" : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${CATS[c].d}"/></svg>`;
const ext = `target="_blank" rel="noopener noreferrer"`;
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`; };
const when = e => e.dayOnly ? (d => d === 0 ? "today" : d === 1 ? "yesterday" : d + " days ago")(Math.round((Date.UTC(...((n => [n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()])(new Date()))) - Math.floor(e.time / 864e5) * 864e5) / 864e5)) : e.ongoing ? "ongoing" : ago(e.time);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
document.title = document.title.replace(/^[^:]+/, NAME); $("#name").textContent = NAME;

/* ---------- State ---------- */
const NETS = { drops: ["Internet drops", "#b79bff"], pops: ["Cloudflare locations", "#6fa3c8"], regions: ["Cloud regions", "#6fa3c8"] };
const S = Object.assign({ view: "both", win: 72, sev: 1, cats: Object.keys(CATS), nets: Object.keys(NETS), overs: ["risk", "places"], tab: "brief", only: true, alerts: false, rail: true, side: true }, store.get("view", {}));
if (S.v !== 2) { S.v = 2; S.tab = "brief"; S.overs = ["risk", ...S.overs.filter(o => o !== "wars" && o !== "risk")]; }   // settings saved by the first version
S.q = "";
const save = () => { const { q, ...keep } = S; store.set("view", keep); };
const D = { feeds: {}, reports: { wiki: [], news: [] }, events: [], drops: [], pops: [], regions: [], quiet: [], wars: {}, services: [], space: null, ratings: [], markets: [], pizza: null, chat: {}, check: null, offline: false };
const HEALTH = {};
let selected = null;

/* ---------- Map ---------- */
const smallCaps = ["Overpass"], none = { type: "FeatureCollection", features: [] };
let map, popup, ready = false;
const setData = (id, features) => map.getSource(id)?.setData({ type: "FeatureCollection", features });
const pt = (o, props) => ({ type: "Feature", geometry: { type: "Point", coordinates: [o.lon, o.lat] }, properties: props });

function drawIcon(cat, sev) {
  const size = { 1: 22, 2: 28, 3: 36 }[sev], r = 2, c = document.createElement("canvas"); c.width = c.height = (size + 4) * r;
  const x = c.getContext("2d"); x.scale(r, r); x.translate(2, 2);
  x.beginPath(); x.arc(size / 2, size / 2, size / 2, 0, 7); x.fillStyle = SEV[sev].color; x.fill(); x.lineWidth = 1.5; x.strokeStyle = "#141d30"; x.stroke();
  const k = size * .62 / 24; x.translate(size * .19, size * .19); x.scale(k, k); const p = new Path2D(CATS[cat].d);
  if (CATS[cat].fill) { x.fillStyle = "#141d30"; x.fill(p); } else { x.strokeStyle = "#141d30"; x.lineWidth = 2.8; x.lineCap = x.lineJoin = "round"; x.stroke(p); }
  return x.getImageData(0, 0, c.width, c.height);
}
function hatch(color) {
  const n = 16, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.strokeStyle = color; x.lineWidth = 2.2;
  for (const o of [-n, 0, n]) { x.beginPath(); x.moveTo(o - 2, n + 2); x.lineTo(o + n + 2, -2); x.stroke(); } return x.getImageData(0, 0, n, n);
}

function makeMap() {
  const text = (extra = {}) => ({ "text-font": smallCaps, "text-max-width": 8, ...extra }), halo = { "text-halo-color": "#141d30", "text-halo-width": 1.4 };
  map = new GLMap({
    container: "map", center: [12, 26], zoom: Math.max(.4, Math.log2($("#map").clientWidth / 512) + .03), minZoom: .2, maxZoom: 14, attributionControl: false, renderWorldCopies: true, dragRotate: false, pitchWithRotate: false,
    style: {
      version: 8, transition: { duration: 0 },
      sources: {
        land: { type: "geojson", data: geo.countries, attribution: "Natural Earth" },
        names: { type: "geojson", data: { type: "FeatureCollection", features: geo.countries.features.filter(f => f.properties.pop > 0).map(f => pt(f.properties, { name: f.properties.short, pop: f.properties.pop })) } },
        tiles: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' },
        track: { type: "geojson", data: none }, blots: { type: "geojson", data: none }, pops: { type: "geojson", data: none }, regions: { type: "geojson", data: none }, check: { type: "geojson", data: none }, events: { type: "geojson", data: none },
      },
      layers: [
        { id: "sea", type: "background", paint: { "background-color": "#141d30" } },
        { id: "land", type: "fill", source: "land", paint: { "fill-color": "#2a3954", "fill-antialias": false } },
        { id: "risk", type: "fill", source: "land", paint: { "fill-color": "rgba(0,0,0,0)", "fill-antialias": false } },
        { id: "water", type: "fill", source: "tiles", "source-layer": "water", minzoom: 4, filter: ["!=", ["get", "class"], "ocean"], paint: { "fill-color": "#141d30" } },
        { id: "sea-detail", type: "fill", source: "tiles", "source-layer": "water", minzoom: 6, paint: { "fill-color": "#141d30" } },
        { id: "wars", type: "fill", source: "land", filter: ["in", "cc", ""], paint: { "fill-pattern": "hatch" } },
        { id: "wars2", type: "fill", source: "land", filter: ["in", "cc", ""], paint: { "fill-pattern": "hatch2" } },
        { id: "roads", type: "line", source: "tiles", "source-layer": "transportation", minzoom: 6, filter: ["in", "class", "motorway", "trunk", "primary"], paint: { "line-color": "#3f5071", "line-width": ["interpolate", ["linear"], ["zoom"], 6, .5, 12, 3] } },
        { id: "states", type: "line", source: "tiles", "source-layer": "boundary", minzoom: 4, filter: ["==", "admin_level", 4], paint: { "line-color": "#3c4d6d", "line-width": .8, "line-dasharray": [3, 2] } },
        { id: "borders", type: "line", source: "land", paint: { "line-color": "#4a5c7e", "line-width": ["interpolate", ["linear"], ["zoom"], 1, .5, 6, 1.4] } },
        { id: "names", type: "symbol", source: "names", maxzoom: 6, filter: [">", ["get", "pop"], ["step", ["zoom"], 45e6, 2.5, 8e6, 3.5, 0]], layout: text({ "text-field": ["get", "name"], "text-size": ["interpolate", ["linear"], ["zoom"], 1, 11, 5, 15] }), paint: { "text-color": "#93a3c0", ...halo } },
        { id: "towns", type: "symbol", source: "tiles", "source-layer": "place", minzoom: 4, filter: ["in", "class", "city", "town", "village"], layout: text({ "text-field": ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]], "text-size": ["match", ["get", "class"], "city", 13, 11.5], "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }), paint: { "text-color": "#b7c3d9", ...halo } },
        { id: "blots", type: "circle", source: "blots", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["*", 15, ["get", "size"]], 6, ["*", 46, ["get", "size"]]], "circle-color": "#080c16", "circle-blur": .75, "circle-opacity": ["case", ["get", "old"], .45, .92] } },
        { id: "track", type: "line", source: "track", paint: { "line-color": "#e8edf6", "line-width": 1.6, "line-dasharray": [2, 2] } },
        { id: "pops", type: "circle", source: "pops", layout: { "circle-sort-key": ["get", "o"] }, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["match", ["get", "state"], "down", 3.2, 1.9], 6, ["match", ["get", "state"], "down", 7, 5]], "circle-color": ["match", ["get", "state"], "down", "#141d30", "slow", "#ff9d3d", "work", "#5b6f92", "#6fa3c8"], "circle-stroke-width": ["match", ["get", "state"], "down", 1.6, 0], "circle-stroke-color": "#b79bff" } },
        { id: "regions", type: "circle", source: "regions", layout: { "circle-sort-key": ["get", "o"] }, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 4.2, 6, 9], "circle-color": ["match", ["get", "state"], "down", "#141d30", "unknown", "#141d30", "slow", "#ff9d3d", "#a9d3ee"], "circle-stroke-width": ["match", ["get", "state"], "down", 2.4, 1.4], "circle-stroke-color": ["match", ["get", "state"], "down", "#b79bff", "unknown", "#6b7b98", "#141d30"] } },
        { id: "blot-rings", type: "circle", source: "blots", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["*", 8, ["get", "size"]], 6, ["*", 22, ["get", "size"]]], "circle-color": "rgba(0,0,0,0)", "circle-stroke-width": 2.4, "circle-stroke-color": "#b79bff", "circle-stroke-opacity": ["case", ["get", "old"], .5, 1] } },
        { id: "check", type: "circle", source: "check", paint: { "circle-radius": 8, "circle-color": ["match", ["get", "state"], "ok", "#5fd0a0", "wait", "#6b7b98", "#ff5252"], "circle-stroke-width": 2, "circle-stroke-color": "#e8edf6" } },
        { id: "events", type: "symbol", source: "events", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["get", "o"], "icon-size": ["interpolate", ["linear"], ["zoom"], 0, .62, 2.5, .85, 5, 1.1] } },
        { id: "picked", type: "circle", source: "events", filter: ["==", "id", ""], paint: { "circle-radius": 24, "circle-color": "rgba(0,0,0,0)", "circle-stroke-width": 2, "circle-stroke-color": "#e8edf6" } },
      ],
    },
  });
  map.on("style.load", () => {
    map.addImage("hatch", hatch("rgba(255,82,82,.42)"), { pixelRatio: 2 }); map.addImage("hatch2", hatch("rgba(255,130,82,.2)"), { pixelRatio: 2 });
    for (const c in CATS) for (const s of [1, 2, 3]) map.addImage(`${c}-${s}`, drawIcon(c, s), { pixelRatio: 2 });
  });
  map.on("error", e => console.debug("map:", e.error?.message));   // missing tiles leave the built-in world map in place
  map.touchZoomRotate.disableRotation(); map.addControl(new NavigationControl({ showCompass: false }), "top-right"); map.addControl(new AttributionControl({ compact: true }), "bottom-right");
  popup = new Popup({ closeButton: false, closeOnClick: false, offset: 16, maxWidth: "300px" });
  const hot = ["events", "check", "blot-rings", "regions", "pops"];
  const at = p => { const h = map.queryRenderedFeatures([[p.x - 5, p.y - 5], [p.x + 5, p.y + 5]], { layers: hot }); return hot.map(l => h.find(f => f.layer.id === l)).find(Boolean); };
  const country = p => map.queryRenderedFeatures(p, { layers: ["land"] })[0]?.properties.cc;
  map.on("mousemove", e => {
    const f = at(e.point); map.getCanvas().style.cursor = f ? "pointer" : "";
    if (!f) {
      const cc = country(e.point), r = cc && S.overs.includes("risk") && D.ratings.find(x => x.cc === cc); if (!r || !r.level.sev) return popup.remove();
      return popup.setLngLat(e.lngLat).setHTML(`${esc(r.name)}<br><span>Risk ${r.score} of 100, ${r.level.name.toLowerCase()}</span>`).addTo(map);
    }
    popup.setLngLat(f.geometry.coordinates).setHTML(tip(f.layer.id, f.properties)).addTo(map);
  });
  map.on("mouseout", () => popup.remove());
  map.on("click", e => { const f = at(e.point); popup.remove(); if (!f) { const cc = country(e.point); return cc ? pickCountry(cc) : pick(null); } f.layer.id === "events" ? pick(f.properties.id) : f.layer.id === "blot-rings" ? pick(f.properties.id) : f.layer.id === "check" ? 0 : pickNode(f.properties.id); });
  map.on("load", () => { ready = true; paint(); });
}
const tip = (l, p) => l === "events" ? `${esc(p.title)}<br><span>${esc(p.place)}</span>` : l === "blot-rings" ? `${esc(p.name)} has gone quiet<br><span>${esc(p.says)}</span>` : `${esc(p.net ? p.net + ", " : "")}${esc(p.name)}<br><span>${esc(p.words)}</span>`;

/* ---------- Filtering ---------- */
const hay = e => (e._h ??= geo.norm([e.title, e.place, geo.ctry.get(e.cc)?.name, CATS[e.cat].name, ...(e.items || e.news || []).map(i => i.text)].join(" ")));
const inTime = e => e.ongoing || Date.now() - e.time < S.win * 36e5;
const base = () => { const q = geo.norm(S.q); return D.events.filter(e => inTime(e) && e.sev >= S.sev && (!q || hay(e).includes(q))); };
const shown = () => base().filter(e => S.cats.includes(e.cat)).sort((a, b) => b.sev - a.sev || (a.ongoing ? 1 : 0) - (b.ongoing ? 1 : 0) || b.time - a.time);
const quietShown = () => { const q = geo.norm(S.q); return D.quiet.filter(x => !q || geo.norm(x.name + " " + (geo.ctry.get(x.cc)?.name || "")).includes(q)); };

let queued = 0;
const refresh = () => { if (!queued) queued = setTimeout(() => { queued = 0; rebuild(); paint(); }, 60); };
function rebuild() {
  D.events = src.mergeEvents([D.feeds.usgs || [], D.feeds.gdacs || [], D.feeds.eonet || [], D.feeds.nws || [], D.feeds.who || [], src.groupReports([...D.reports.news, ...D.reports.wiki])]);
  const told = new Set(), outages = [...D.reports.news, ...D.reports.wiki].filter(r => r.kind === "outage" && r.place && !told.has(r.text) && told.add(r.text)).map(r => ({ ...r.place, cat: "outage", sev: 2, title: r.text, place: r.place.name, time: r.time, dayOnly: r.dayOnly, url: r.url, outlet: r.outlet }));
  D.quiet = net.quietSpots(D, D.events, outages);
  D.ratings = an.rate(D); D.brief = an.brief(D);
}
function paint() {
  const ev = shown(), on = S.view !== "network", nets = S.view !== "events";
  if (ready) {
    setData("events", on ? ev.map(e => pt(e, { id: e.id, icon: `${e.cat}-${e.sev}`, o: e.sev * 10 + (e.cat === "conflict" ? 5 : 0), title: e.title, place: e.place + (e.count > 1 ? ` (${e.count} reports)` : "") })) : []);
    const nodes = (rows, key) => setData(key, nets && S.nets.includes(key) ? rows.map(r => pt(r, { id: r.id, state: r.state, name: r.name, net: r.net, words: r.words, o: r.state === "ok" ? 0 : r.state === "work" ? 1 : 2 })) : []);
    nodes(D.pops, "pops"); nodes(D.regions, "regions");
    // Quiet spots show in every view: they're the point of the page.
    setData("blots", S.nets.includes("drops") ? quietShown().map(q => pt(q, { id: q.id, name: q.name, says: q.signals[0].says, old: !!q.known, size: Math.min(1.8, .85 + q.score * .25) })) : []);
    setData("check", D.check ? D.check.map(c => pt(c, c)) : []);
    const tier = t => ["in", "cc", ...(S.overs.includes("wars") && on ? Object.keys(D.wars).filter(c => D.wars[c].tier === t) : [""])];
    const rated = S.overs.includes("risk") && on ? D.ratings.filter(r => r.level.sev) : [], tint = { 1: "#5f583f", 2: "#875628", 3: "#933339" };
    map.setPaintProperty("risk", "fill-color", rated.length ? ["match", ["get", "cc"], ...rated.flatMap(r => [r.cc, tint[r.level.sev]]), "rgba(0,0,0,0)"] : "rgba(0,0,0,0)");
    map.setFilter("wars", tier(1)); map.setFilter("wars2", tier(2));
    for (const l of ["names", "towns"]) map.setLayoutProperty(l, "visibility", S.overs.includes("places") ? "visible" : "none");
    map.setFilter("picked", ["==", "id", selected || ""]);
    const sel = D.events.find(e => e.id === selected); setData("track", sel?.track ? [{ type: "Feature", geometry: { type: "LineString", coordinates: sel.track }, properties: {} }] : []);
  }
  const all = base(), n = {}; all.forEach(e => n[e.cat] = (n[e.cat] || 0) + 1);
  for (const c in CATS) $(`#cats [data-n=${c}]`).textContent = n[c] || 0;
  $("[data-n=drops]").textContent = D.quiet.length; $("[data-n=pops]").textContent = D.pops.length || ""; $("[data-n=regions]").textContent = D.regions.length || "";
  $("#n-quiet").textContent = D.quiet.filter(q => !q.known).length || "";
  panel(ev);
}

/* ---------- Side lists ---------- */
let lastPanel = "";
function panel(ev = shown()) {
  const el = $("#panel"), html = { brief: briefHTML, markets: marketsHTML, news: newsHTML, events: () => eventsHTML(ev), quiet: quietHTML, net: netHTML }[S.tab]();
  if (html === lastPanel) return; lastPanel = html;
  const box = document.activeElement?.id === "host" ? { v: $("#host").value, s: $("#host").selectionStart } : null, top = el.scrollTop, val = $("#host")?.value;
  el.innerHTML = html; el.scrollTop = top;
  if ($("#host") && val) $("#host").value = val; if (box && $("#host")) { $("#host").focus(); $("#host").setSelectionRange(box.s, box.s); }
}
const loading = ids => ids.some(i => HEALTH[i]?.state === "wait"), dead = ids => ids.every(i => HEALTH[i]?.state === "bad");
function eventsHTML(ev) {
  if (!ev.length) return `<p class="empty">${loading(["usgs", "gdacs", "wiki"]) ? "Loading events." : dead(["usgs", "gdacs", "wiki"]) ? "The event feeds can't be reached. Check your connection. This page keeps trying by itself." : "Nothing matches these filters. Try a longer time range or a lower seriousness."}</p>`;
  return `<p class="intro">${plural(ev.length, "event")} match your filters.</p>` + ev.slice(0, 200).map(e => `<button class="row" data-pick="${esc(e.id)}" style="--c:${SEV[e.sev].color}">${glyph(e.cat)}<span><strong>${esc(e.title)}</strong><span class="meta">${esc(e.place)}${e.place ? ", " : ""}${when(e)}${e.count > 1 ? `, ${e.count} reports` : ""}</span></span></button>`).join("") + (ev.length > 200 ? `<p class="empty">Showing the first 200 of ${ev.length}. Narrow the filters to see the rest.</p>` : "");
}
const up = n => n > 0 ? "up " + n : "down " + -n;
/** Small columns, one per day. Every bar carries its number, so nothing depends on hovering. */
function bars(rows, sum) {
  const top = Math.max(1, ...rows.map(r => r.n));
  return `<div class="bars" role="img" aria-label="${esc(sum + ": " + rows.map(r => `${r.long} ${r.n}`).join(", "))}">${rows.map(r => `<div title="${esc(`${r.long}: ${r.n}`)}"><b>${r.n || (rows.length > 7 ? "" : 0)}</b><i style="height:${Math.round(r.n / top * 46)}px"${r.part ? ' class="part"' : ""}></i><span>${r.name}</span></div>`).join("")}</div>`;
}
const riskRow = r => `<button class="risk" data-cc="${r.cc}" style="--c:${r.level.color}"><span class="rn">${esc(r.name)}</span><span class="rl"><i class="dot"></i>${r.level.name}</span><b>${r.score}</b><span class="meter"><i style="width:${r.score}%"></i></span><span class="ch">${Math.abs(r.change) >= 3 ? up(r.change) + " in a day" : "steady"}</span></button>`;
let allRisk = false;
function briefHTML() {
  if (!D.brief?.length && loading(["usgs", "gdacs", "wiki", "wars"])) return `<p class="empty">Reading the feeds.</p>`;
  const q = geo.norm(S.q), rated = D.ratings.filter(r => r.level.sev && (!q || geo.norm(r.name).includes(q))), rows = allRisk || q ? rated : rated.slice(0, 8);
  const days = an.perDay(D.reports.wiki), wd = t => new Date(t).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" }), pz = D.pizza;
  return `<h3 class="sub">Right now</h3><ul class="points">${D.brief.map(b => `<li><button ${b.go.cc ? `data-cc="${b.go.cc}"` : b.go.id ? `data-pick="${esc(b.go.id)}"` : `data-tab="${b.go.tab}"`}>${esc(b.text)}</button></li>`).join("") || "<li>Nothing stands out in the feeds.</li>"}</ul>
  <h3 class="sub">Highest risk</h3>${rows.map(riskRow).join("") || `<p class="empty">${q ? "No rated country matches your search." : "No country is rated above low."}</p>`}${rated.length > rows.length ? `<button class="plain more" id="allrisk">Show all ${rated.length} rated countries</button>` : allRisk && !q ? `<button class="plain more" id="allrisk">Show fewer</button>` : ""}<button class="plain more" id="how">How ratings work</button>
  <h3 class="sub">Conflict reports per day</h3><p class="meta">From Wikipedia's daily log. Today isn't over yet.</p>${bars(days.map((d, i) => ({ n: d.conflict, name: i === 6 ? "Today" : wd(d.day), long: i === 6 ? "Today so far" : wd(d.day), part: i === 6 })), "Conflict reports per day")}
  <h3 class="sub">Pentagon Pizza Index</h3>${pz ? `<p class="pz"><strong>${["Ovens cold", "Warming up", "Extra large"][pz.level]}</strong> ${pz.today ? plural(pz.today, "post") : "No posts"} in 24 hours. A normal day has about ${pz.usual < 1.5 ? "one" : Math.round(pz.usual)}.</p>${bars(pz.perDay.map((n, i) => ({ n, name: i === 13 ? "Now" : i === 0 ? "13d ago" : "", long: i === 13 ? "Last 24 hours" : `${13 - i} days ago` })), "Posts about Pentagon pizza per day")}<p class="meta">Legend says pizza orders near the Pentagon jump before a crisis. The sites that tracked the shops have shut down, so this counts Bluesky posts about it. It follows the news as much as it predicts it, and it doesn't affect any rating.</p>` : `<p class="meta">${HEALTH.pizza?.state === "bad" ? "Pizza intelligence can't be reached right now." : "Counting pizzas."}</p>`}`;
}
const market = m => `<a class="mkt" href="${href(m.url)}" ${ext}><strong>${esc(m.title)}</strong><b>${an.pct(m.p)}</b><span class="meter"><i style="width:${Math.max(1, m.p * 100)}%"></i></span><span class="meta">${Math.abs(m.day) >= .01 ? up(Math.round(m.day * 100)) + (Math.abs(Math.round(m.day * 100)) === 1 ? " point" : " points") + " in a day" : "steady"}, $${m.vol >= 1e6 ? (m.vol / 1e6).toFixed(1) + "M" : Math.round(m.vol / 1e3) + "K"} traded today${m.options > 1 ? `, one of ${m.options} dates or options` : ""}</span></a>`;
function marketsHTML() {
  const q = geo.norm(S.q), list = D.markets.filter(m => !q || geo.norm(m.title + " " + m.ccs.map(c => geo.ctry.get(c)?.name).join(" ")).includes(q));
  return `<p class="intro">What people on Polymarket are betting will happen, busiest first. The number is the chance the price implies. Bettors can be wrong, and small markets are easy to push around.</p>` + (list.map(market).join("") || `<p class="empty">${loading(["markets"]) ? "Loading odds." : dead(["markets"]) ? "Polymarket can't be reached right now. Trying again shortly." : "No matching markets."}</p>`);
}
function pickCountry(cc, fly) {
  selected = null; const c = geo.ctry.get(cc); if (!c) return;
  const r = D.ratings.find(x => x.cc === cc), ev = D.events.filter(e => e.cc === cc && (e.ongoing || Date.now() - e.time < 7 * 864e5)).sort((a, b) => b.sev - a.sev || b.time - a.time), mk = D.markets.filter(m => m.ccs.includes(cc)).slice(0, 4), q = D.quiet.filter(x => x.cc === cc);
  openCard(`<h2>${esc(c.name)}</h2><p class="where">${r ? `Risk ${r.score} of 100, ${r.level.name.toLowerCase()}. ${Math.abs(r.change) >= 3 ? up(r.change)[0].toUpperCase() + up(r.change).slice(1) + " in a day" : "Steady over the past day"}.` : "Nothing in the feeds suggests a raised risk."}</p>${r ? `<div class="parts" style="--c:${r.level.color}">${r.parts.map(p => `<div><span>${p.name}</span><b>${p.pts} of ${p.max}</b><span class="meter"><i style="width:${p.pts / p.max * 100}%"></i></span><small>${esc(p.why.map(an.end).join(" "))}</small></div>`).join("")}</div>` : ""}${ev.length ? `<h3>Events, past 7 days</h3><ul>${ev.slice(0, 8).map(e => `<li><button class="pin" data-pick="${esc(e.id)}">${esc(e.title)}</button><small>${e.place === c.name ? "" : esc(e.place) + ", "}${when(e)}${e.count > 1 ? `, ${e.count} reports` : ""}</small></li>`).join("")}</ul>${ev.length > 8 ? `<p class="note">and ${ev.length - 8} more</p>` : ""}` : ""}${mk.length ? `<h3>Betting odds</h3>${mk.map(market).join("")}` : ""}${q.length ? `<h3>Internet</h3><ul>${q.map(x => `<li><button class="pin" data-pick="${esc(x.id)}">${esc(x.name)}</button><small>${esc(x.signals[0].says)}</small></li>`).join("")}</ul>` : ""}<div data-posts="${esc(c.name)}"></div>`, r?.level.sev ? r.level.color : "var(--ok)", fly && { at: [c.lon, c.lat], z: 3.4 });
  paint(); loadPosts();
}
function newsHTML() {
  const q = geo.norm(S.q), list = D.reports.news.filter(r => (!S.only || r.kind && !r.talk) && (!q || geo.norm(r.text + " " + (r.place?.name || "")).includes(q))).sort((a, b) => b.time - a.time).slice(0, 120);
  const chat = Object.entries(D.chat), rates = chat.length ? `<h3 class="sub">What people are posting about</h3><table class="tbl">${chat.map(([t, c]) => `<tr><td><a href="https://bsky.app/search?q=${encodeURIComponent(t)}" ${ext}>${esc(t)}</a></td><td class="${c.ratio >= 3 ? "bad" : ""}">${c.rate < 1 ? (c.rate * 60).toFixed(0) + " an hour" : c.rate.toFixed(1) + " a minute"}${c.ratio ? c.ratio >= 1.5 ? `, ${c.ratio.toFixed(1)} times usual` : ", about usual" : ""}</td></tr>`).join("")}</table>` : "";
  return `<label class="opt"><input type="checkbox" id="only" ${S.only ? "checked" : ""}>Emergencies only</label>` + (list.map(r => `<article class="news${r.live && r.isNew && Date.now() - r.time < 6e4 ? " fresh" : ""}"><a href="${href(r.url)}" ${ext}>${esc(r.text)}</a><div class="meta"><span>${esc(r.outlet)}, ${ago(r.time)}</span>${r.place && r.kind ? `<button class="pin" data-fly="${r.place.lon},${r.place.lat},${r.place.rough ? 3.4 : 6}">${esc(r.place.name)}</button>` : ""}</div></article>`).join("") || `<p class="empty">${HEALTH.news?.state === "wait" ? "Loading headlines." : HEALTH.news?.state === "bad" ? "Headlines can't be reached right now. Trying again shortly." : "No matching headlines."}</p>`) + rates;
}
const cause = q => q.known ? `<p class="meta">${esc(q.known)}</p>` : q.causes.length ? `<p class="why">Possibly: ${esc(q.causes[0].e.title)}, ${when(q.causes[0].e)}</p>` : `<p class="why none">Nothing reported nearby yet</p>`;
function quietHTML() {
  const list = quietShown(), wait = loading(["ioda", "cloudflare", "clouds"]);
  return `<p class="intro">Places where the internet suddenly dropped. Most turn out to be ordinary faults. A few are the first sign of something bigger.</p>${D.offline ? `<p class="empty">Your own connection looks unreliable, so cloud checks are paused.</p>` : ""}` + (list.map(q => `<button class="quiet${q.known ? " old" : ""}" data-pick="${esc(q.id)}"><h3>${esc(q.name)}</h3>${q.signals.slice(0, 3).map(s => `<p>${esc(s.says)}</p>`).join("")}${q.signals.length > 3 ? `<p>and ${plural(q.signals.length - 3, "more signal")}</p>` : ""}<p class="meta">${q.known ? "Long-running" : "Started " + ago(q.since)}</p>${cause(q)}</button>`).join("") || `<p class="empty">${wait ? "Listening." : dead(["ioda", "cloudflare"]) ? "The outage feeds can't be reached, so quiet spots can't be detected right now." : "No unusual silence anywhere right now."}</p>`);
}
function netHTML() {
  const by = {}; D.regions.forEach(r => (by[r.net] ??= []).push(r)); const cf = D.pops, up = cf.filter(p => p.state !== "down").length, lvl = { none: "", minor: "bad", major: "bad", critical: "bad", maintenance: "", unknown: "off" };
  const sp = D.space, m = sp && Math.max(sp.radio, sp.radiation, sp.geomagnetic);
  return `<h3 class="sub">Check any site</h3><p class="meta">Tries it from 30 countries and shows the answers on the map.</p><form class="check" id="check"><input type="text" id="host" placeholder="example.com" aria-label="Web address to check" autocapitalize="none" autocorrect="off" spellcheck="false"><button ${D.checking ? "disabled" : ""}>${D.checking ? "Checking" : "Check"}</button></form><div id="checked">${D.checkMsg ? `<p class="intro">${esc(D.checkMsg)}</p>` : ""}${D.check ? `<button class="plain" id="clearcheck" style="margin-left:-8px">Clear from map</button>` : ""}</div>
  <h3 class="sub">Global networks</h3><table class="tbl">${cf.length ? `<tr><td>Cloudflare</td><td>${up} of ${cf.length} locations online</td></tr>` : ""}${Object.entries(by).map(([n, r]) => { const ok = r.filter(x => x.state !== "down" && x.state !== "unknown").length; return `<tr><td>${esc(n)}</td><td class="${ok < r.length ? "bad" : ""}">${ok} of ${r.length} regions answering you</td></tr>`; }).join("") || (cf.length ? "" : `<tr><td>Checking networks.</td><td></td></tr>`)}</table>
  <h3 class="sub">Internet services</h3><table class="tbl">${D.services.map(s => `<tr><td><a href="${href(s.url)}" ${ext}>${esc(s.name)}</a></td><td class="${lvl[s.level] ?? ""}">${esc(s.words)}</td></tr>`).join("") || "<tr><td>Loading.</td><td></td></tr>"}</table>
  ${sp ? `<h3 class="sub">Space weather</h3><p class="meta">${m ? `Active: radio blackout R${sp.radio}, radiation storm S${sp.radiation}, geomagnetic storm G${sp.geomagnetic}. Scales run from 0 to 5.` : "Quiet. No solar storms affecting radio, satellites or power grids."}</p>` : ""}`;
}

/* ---------- Detail card ---------- */
const nearby = (o, d = 500) => { const n = [...D.regions, ...D.pops].map(r => ({ r, d: geo.km(o, r) })).filter(x => x.d < d).sort((a, b) => (b.r.state === "down") - (a.r.state === "down") || a.d - b.d); return n; };
function netNear(o) {
  const drop = D.quiet.filter(q => !q.known && (q.cc === o.cc || geo.km(q, o) < 400)), n = nearby(o), down = n.filter(x => x.r.state === "down");
  return `<h3>Internet nearby</h3><p class="note" style="margin-top:0">${drop.length ? drop.map(q => `${esc(q.name)}: ${esc(q.signals[0].says)}.`).join(" ") : "No unusual drop detected."} ${n.length ? `${n.length - down.length} of ${plural(n.length, "network location")} within 500 km ${n.length - down.length === 1 ? "is" : "are"} up.` : ""}</p>`;
}
function openCard(html, color, zoom) { const c = $("#card"); c.style.setProperty("--c", color); c.innerHTML = `<button class="plain close" data-close="card">Close</button>${html}`; c.hidden = false; c.scrollTop = 0; if (zoom) map.easeTo({ center: zoom.at, zoom: Math.max(map.getZoom(), zoom.z), offset: innerWidth < 1000 ? [0, -40] : [90, -60], duration: matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 700 }); }
function pick(id, fly) {
  selected = id; if (!id) { $("#card").hidden = true; paint(); return; }
  const q = D.quiet.find(x => x.id === id), e = D.events.find(x => x.id === id);
  if (q) openCard(`<h2>${esc(q.name)} has gone quiet</h2><p class="where">${q.known ? "Long-running" : "Started " + ago(q.since)}</p>${q.known ? `<p class="note">${esc(q.known)}</p>` : ""}<h3>What dropped</h3><ul>${q.signals.map(s => `<li>${s.url ? `<a href="${href(s.url)}" ${ext}>${esc(s.says)}</a>` : esc(s.says)}<small>${s.known ? "" : ago(s.since)}${s.weak ? ". Weak signal on its own" : ""}</small></li>`).join("")}</ul>${q.known ? "" : `<h3>Possible reasons nearby</h3>${q.causes.length ? `<ul>${q.causes.map(({ e }) => `<li>${e.cat === "outage" ? `<a href="${href(e.url)}" ${ext}>${esc(e.title)}</a>` : `<button class="pin" data-pick="${esc(e.id)}">${esc(e.title)}</button>`}<small>${esc(e.outlet || e.place)}, ${when(e)}</small></li>`).join("")}</ul><p class="note">Close in place and time. That doesn't prove a link.</p>` : `<p class="note" style="margin-top:0">Nothing on this map explains it yet. It could be a power cut, a cable fault, a government shutdown or a glitch in the data.</p>`}`}<div data-posts="${esc(q.name.split(",")[0])} ${q.kinds ? "internet" : ""}"></div>`, "var(--quiet)", fly && { at: [q.lon, q.lat], z: 4 });
  else if (e) openCard(`<h2>${esc(e.count > 1 ? `${CATS[e.cat].name}: ${e.place}` : e.title)}</h2><p class="where">${e.count > 1 ? `${e.count} reports, latest ${when(e)}` : `${esc(e.place)}${e.place ? ", " : ""}${when(e)}`}. ${SEV[e.sev].name}.</p>${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}${e.facts.length ? `<dl>${e.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}${e.items ? `${e.rough ? `<p class="note">The exact spot isn't known, so this is placed at the centre of the country.</p>` : ""}<ul style="margin-top:12px">${e.items.slice(0, 25).map(i => `<li><a href="${href(i.url)}" ${ext}>${esc(i.text)}</a><small>${esc([i.outlet, i.via && "via " + i.via].filter(Boolean).join(" "))}, ${when(i)}</small></li>`).join("")}</ul>` : `<a class="go" href="${href(e.url)}" ${ext}>Full report from ${esc(e.src)}</a>${(e.also || []).map(([n, u]) => `<br><a class="go" style="margin-top:4px" href="${href(u)}" ${ext}>Also reported by ${esc(n)}</a>`).join("")}`}${e.news ? `<h3>In the news</h3><ul>${e.news.slice(0, 8).map(i => `<li><a href="${href(i.url)}" ${ext}>${esc(i.text)}</a><small>${esc(i.outlet || i.via)}, ${when(i)}</small></li>`).join("")}</ul>` : ""}${netNear(e)}<div data-posts="${esc(postQuery(e))}"></div>`, SEV[e.sev].color, fly && { at: [e.lon, e.lat], z: e.rough ? 3.2 : 5 });
  else { selected = null; $("#card").hidden = true; }
  paint(); loadPosts();
}
const postQuery = e => { const p = (e.cat === "quake" ? e.place.split(/ of /).pop() : e.place).split(/[,;]/)[0].trim() || geo.ctry.get(e.cc)?.name || ""; return `${p} ${{ quake: "earthquake", storm: "storm", weather: "warning", flood: "flood", fire: "fire", volcano: "volcano", drought: "drought", health: "outbreak", conflict: "", incident: "" }[e.cat]}`.trim(); };
function pickNode(id) {
  selected = null; const r = [...D.regions, ...D.pops].find(x => x.id === id); if (!r) return;
  openCard(`<h2>${esc(r.net)}, ${esc(r.name)}</h2><p class="where">${esc(r.words)}${r.ms ? ` in ${Math.round(r.ms)} ms from your connection` : ""}.</p><dl><dt>Code</dt><dd>${esc(r.code)}</dd>${r.since && r.state !== "ok" ? `<dt>Since</dt><dd>${ago(r.since)}</dd>` : ""}</dl>${r.known ? `<p class="note">${esc(r.known)}</p>` : ""}<p class="note">${r.net === "Cloudflare" ? "Reported by Cloudflare's status page." : "Tested directly from your browser every five minutes."}</p>`, r.state === "down" ? "var(--quiet)" : "var(--ok)"); paint();
}
async function loadPosts() {
  const el = $("#card [data-posts]"); if (!el) return; const q = el.dataset.posts; let html = "";
  try { const by = new Set(), p = (await src.searchPosts(q, 30)).filter(x => Date.now() - x.time < 7 * 864e5 && !by.has(x.who) && by.add(x.who)).slice(0, 8); html = p.length ? `<ul>${p.map(x => `<li><a href="${href(x.url)}" ${ext}>${esc(x.text || "Post without text")}</a><small>${esc(x.who)}, ${ago(x.time)}</small></li>`).join("")}</ul>` : `<p class="note" style="margin-top:0">No recent posts found.</p>`; } catch { html = `<p class="note" style="margin-top:0">Posts can't be loaded right now.</p>`; }
  if (el.isConnected) el.innerHTML = `<h3>What people are posting</h3><p class="note" style="margin:0 0 6px">Public Bluesky posts matching “${esc(q)}”. Nobody has verified these.</p>${html}`;
}

/* ---------- Feeds ---------- */
const FEED = {};
function feed(id, name, every, run, hiddenToo = true) {
  HEALTH[id] = { name, state: "wait" };
  let fails = 0;
  FEED[id] = async () => {
    if (!hiddenToo && document.hidden) return setTimeout(FEED[id], 15000);
    try { await run(); fails = 0; Object.assign(HEALTH[id], { state: "good", at: Date.now(), why: "" }); }
    catch (e) { fails++; Object.assign(HEALTH[id], { state: "bad", why: e.message }); }
    lamp(); refresh(); setTimeout(FEED[id], (fails ? Math.min(every, 20 * 2 ** fails) : every) * 1000);
  };
  FEED[id]();
}
function lamp() {
  const h = Object.values(HEALTH), bad = h.filter(x => x.state === "bad").length, wait = h.filter(x => x.state === "wait").length, live = h.length - bad - wait;
  $(".lamp").className = "lamp " + (bad > h.length / 2 ? "bad" : bad ? "part" : wait ? "" : "good"); $("#health span").textContent = `${live} of ${h.length} feeds live`; $("#health").setAttribute("aria-label", $("#health span").textContent);
}

const known = new Set(); let primed = false;
function announce() {
  if (!primed) { D.events.forEach(e => known.add(e.id)); D.quiet.forEach(q => known.add(q.id)); return; }
  for (const e of [...D.events.filter(e => (e.sev === 3 || e.mag >= 6.5) && !e.ongoing && !e.dayOnly && Date.now() - e.time < 36e5), ...D.quiet.filter(q => q.kinds > 1 && !q.known)]) {
    if (known.has(e.id)) continue; known.add(e.id);
    const title = e.signals ? `${e.name} has gone quiet` : e.title, body = e.signals ? e.signals.map(s => s.says).join(". ") : e.place;
    $("#live").textContent = `${title}. ${body}`;
    if (ready) { const el = document.createElement("div"); el.innerHTML = `<div class="pulse" style="--c:${e.signals ? "#b79bff" : SEV[e.sev].color}"></div>`; const m = new Marker({ element: el }).setLngLat([e.lon, e.lat]).addTo(map); setTimeout(() => m.remove(), 15000); }
    if (S.alerts && "Notification" in window && Notification.permission === "granted") { try { const n = new Notification(title, { body, tag: e.id, icon: "icon.svg" }); n.onclick = () => { focus(); pick(e.id, true); n.close(); }; } catch { /* phones need an installed app for this */ } }
  }
  D.events.forEach(e => known.add(e.id)); D.quiet.forEach(q => q.kinds > 1 && known.add(q.id));
}

function start() {
  for (const f of src.EVENT_FEEDS) feed(f.id, f.name, f.every, async () => { const r = await f.run(); f.reports ? D.reports.wiki = r : D.feeds[f.id] = r; });
  HEALTH.news = { name: "Live headlines (Bluesky)", state: "wait" };
  const news = async () => {
    try {
      await src.headlines((items, isNew) => {
        const seen = new Set(D.reports.news.map(n => n.url)); for (const i of items) if (!seen.has(i.url)) { seen.add(i.url); i.isNew = isNew; D.reports.news.push(i); }
        if (D.reports.news.length > 900) D.reports.news = D.reports.news.sort((a, b) => b.time - a.time).slice(0, 700); refresh();
      }, up => { Object.assign(HEALTH.news, { state: up ? "good" : "bad", at: up ? Date.now() : HEALTH.news.at, why: up ? "" : "connection dropped, reconnecting" }); lamp(); });
    } catch (e) { Object.assign(HEALTH.news, { state: "bad", why: e.message }); lamp(); refresh(); setTimeout(news, 60000); }
  }; news();
  feed("chatter", "Posting rates (Bluesky)", 300, async () => {
    const now = await src.chatter(), hist = store.get("chatter", {});
    for (const [t, rate] of Object.entries(now)) { const h = hist[t] ??= [], s = [...h].sort((a, b) => a - b), mid = s[s.length >> 1]; D.chat[t] = { rate, ratio: h.length >= 6 && mid ? rate / mid : 0 }; h.push(+rate.toFixed(3)); if (h.length > 288) h.shift(); }
    store.set("chatter", hist);
  }, false);
  feed("wars", "Active wars (Wikipedia)", 43200, async () => { D.wars = await src.wars(); });
  feed("markets", "Betting odds (Polymarket)", 600, async () => { D.markets = await src.markets(); }, false);
  feed("pizza", "Pentagon pizza chatter (Bluesky)", 1800, async () => { D.pizza = await src.pizza(); }, false);
  feed("ioda", "Internet outage detection (IODA)", 300, async () => { D.drops = await net.ioda(); });
  feed("cloudflare", "Cloudflare locations", 120, async () => { D.pops = await net.cloudflare(); });
  feed("clouds", "Cloud region checks", 300, async () => { const first = !D.regions.length, r = await net.clouds(x => { if (first && x.state !== "down") { D.regions = [...D.regions, x]; refresh(); } }); D.regions = r.rows; D.offline = r.offline; if (r.offline) throw new Error("your own connection looks unreliable"); }, false);
  feed("services", "Service status pages", 300, async () => { D.services = await net.services(); });
  feed("space", "Space weather (NOAA)", 900, async () => { D.space = await src.spaceWeather(); });
  feed("radar", "Rain radar (RainViewer)", 600, async () => { D.radar = await src.radar(); if (S.overs.includes("radar")) radar(); });
  setInterval(refresh, 30000); setInterval(announce, 5000); setTimeout(() => primed = true, 45000);
}
function radar() {
  if (!ready) return setTimeout(radar, 500);
  const on = S.overs.includes("radar") && D.radar; if (map.getLayer("radar")) { map.removeLayer("radar"); map.removeSource("radar"); }
  if (on) { map.addSource("radar", { type: "raster", tiles: [D.radar], tileSize: 256, maxzoom: 7, attribution: '<a href="https://www.rainviewer.com" target="_blank" rel="noopener">RainViewer</a>' }); map.addLayer({ id: "radar", type: "raster", source: "radar", paint: { "raster-opacity": .65 } }, "names"); }
}

/* ---------- Controls ---------- */
const press = (sel, key, val) => document.querySelectorAll(`${sel} button`).forEach(b => b.setAttribute("aria-pressed", String(b.dataset[key]) === String(val)));
function controls() {
  const row = (group, id, mark, name, n) => `<label><input type="checkbox" data-group="${group}" value="${id}" ${S[group].includes(id) ? "checked" : ""}>${mark}<span>${name}</span>${n ? `<output data-n="${id}"></output>` : ""}</label>`, dot = s => `<span class="g key" style="${s}"></span>`;
  $("#cats").innerHTML = Object.entries(CATS).map(([k, c]) => row("cats", k, glyph(k), c.name, 1)).join("");
  $("#nets").innerHTML = row("nets", "drops", dot("border:2.5px solid var(--quiet)"), "Quiet spots", 1) + row("nets", "pops", dot("background:var(--ok);width:7px;height:7px"), "Cloudflare locations", 1) + row("nets", "regions", dot("background:#a9d3ee"), "Cloud regions", 1);
  $("#overs").innerHTML = row("overs", "risk", dot("border-radius:2px;background:linear-gradient(90deg,#dccf9f,#ff9d3d,#ff5252)"), "Risk ratings") + row("overs", "wars", dot("border-radius:2px;background:repeating-linear-gradient(135deg,#ff5252 0 2px,#2a3954 2px 5px)"), "Countries at war") + row("overs", "radar", dot("border-radius:2px;background:linear-gradient(90deg,#3b82c4,#5fd0a0)"), "Rain radar") + row("overs", "places", dot("border-radius:2px;border:1.5px solid var(--soft)"), "Place names");
  const sync = () => { press("#view", "v", S.view); press("#sev", "s", S.sev); $("#window").value = S.win; document.querySelectorAll(".tabs button").forEach(b => { const on = b.dataset.t === S.tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on) $("#panel").setAttribute("aria-labelledby", b.id); }); $("#alerts").setAttribute("aria-pressed", S.alerts); $("#alerts").textContent = S.alerts ? "Alerts on" : "Alert me"; document.querySelector(".all").textContent = S.cats.length === Object.keys(CATS).length ? "Hide all" : "Show all";
    for (const [id, key, name, open] of [["foldrail", "rail", "filters", "["], ["foldside", "side", "lists", "]"]]) { const b = $("#" + id); b.setAttribute("aria-expanded", S[key]); b.setAttribute("aria-label", (S[key] ? "Hide " : "Show ") + name); b.title = `${S[key] ? "Hide" : "Show"} ${name} (${open})`; document.body.classList.toggle("no-" + key, !S[key]); } };
  const fold = key => { S[key] = !S[key]; change(); };
  $("#foldrail").onclick = () => fold("rail"); $("#foldside").onclick = () => fold("side");
  const change = () => { save(); sync(); lastPanel = ""; paint(); };
  $("#view").onclick = e => { const v = e.target.dataset.v; if (!v) return; S.view = v; if (v === "network" && !["quiet", "net"].includes(S.tab)) S.tab = "quiet"; if (v === "events" && ["quiet", "net"].includes(S.tab)) S.tab = "brief"; change(); };
  $("#sev").onclick = e => { const b = e.target.closest("button"); if (b) { S.sev = +b.dataset.s; change(); } };
  $("#window").onchange = e => { S.win = +e.target.value; change(); };
  $("#q").oninput = e => { S.q = e.target.value; lastPanel = ""; paint(); };
  $(".tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { S.tab = b.dataset.t; S.side = true; $("#panel").scrollTop = 0; change(); } };
  $(".tabs").onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const t = [...document.querySelectorAll(".tabs button")], n = t[(t.findIndex(b => b.dataset.t === S.tab) + d + t.length) % t.length]; n.click(); n.focus(); };
  $("#rail").addEventListener("change", e => { const { group } = e.target.dataset; if (!group) return; const s = new Set(S[group]); e.target.checked ? s.add(e.target.value) : s.delete(e.target.value); S[group] = [...s]; if (e.target.value === "radar") radar(); change(); });
  document.querySelector(".all").onclick = e => { e.preventDefault(); const full = S.cats.length === Object.keys(CATS).length; S.cats = full ? [] : Object.keys(CATS); document.querySelectorAll("#cats input").forEach(i => i.checked = !full); change(); };
  $("#openrail").onclick = () => $("#rail").classList.add("open");
  $("#alerts").onclick = async () => { if (!S.alerts) { if (!("Notification" in window)) return dialog("Alerts aren't available here", "<p>This browser can't show notifications from web pages. On a phone, add this page to your home screen first.</p>"); if (await Notification.requestPermission() !== "granted") return dialog("Notifications are blocked", "<p>Allow notifications for this site in your browser settings, then try again.</p>"); } S.alerts = !S.alerts; change(); if (S.alerts) dialog("Alerts are on", "<p>You'll get a notification for severe events, earthquakes of magnitude 6.5 or more, and places where two separate signs of an outage appear together.</p><p>Keep this page open in a tab. Alerts stop when it's closed.</p>"); };
  $("#health").onclick = () => dialog("Feeds", `<table class="tbl">${Object.values(HEALTH).map(h => `<tr><td>${esc(h.name)}</td><td class="${h.state === "bad" ? "bad" : ""}">${h.state === "good" ? "Updated " + ago(h.at) : h.state === "wait" ? "Connecting" : esc(h.why || "Not answering") + (h.at ? `, last updated ${ago(h.at)}` : "")}</td></tr>`).join("")}</table>`);
  $("#about").onclick = () => dialog("Sources and limits", ABOUT);
  document.addEventListener("click", e => {
    const p = e.target.closest("[data-pick]"), f = e.target.closest("[data-fly]"), c = e.target.closest("[data-close]");
    const co = e.target.closest("[data-cc]"), tb = e.target.closest("[data-tab]");
    if (co) pickCountry(co.dataset.cc, true); if (tb) { S.tab = tb.dataset.tab; $("#panel").scrollTop = 0; change(); }
    if (e.target.id === "allrisk") { allRisk = !allRisk; paint(); } if (e.target.id === "how") dialog("How ratings work", HOW);
    if (p) pick(p.dataset.pick, true); if (f) { const [x, y, z] = f.dataset.fly.split(",").map(Number); map.easeTo({ center: [x, y], zoom: z }); }
    if (c) c.dataset.close === "rail" ? $("#rail").classList.remove("open") : c.dataset.close === "card" ? pick(null) : $("#dlg").close();
    if (e.target.id === "only") { S.only = e.target.checked; change(); } if (e.target.id === "clearcheck") { D.check = null; D.checkMsg = ""; paint(); }
    if (e.target === $("#dlg")) $("#dlg").close();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#dlg").open) { $("#rail").classList.remove("open"); if (!$("#card").hidden) pick(null); } if ((e.key === "[" || e.key === "]") && !e.metaKey && !e.ctrlKey && !/INPUT|SELECT/.test(e.target.tagName) && !$("#dlg").open) fold(e.key === "[" ? "rail" : "side");
    if (e.key === "/" && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (!S.rail) fold("rail"); $("#q").focus(); } });
  document.addEventListener("submit", async e => {
    if (e.target.id !== "check") return; e.preventDefault(); const host = $("#host").value.trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, ""); if (!host || D.checking) return;
    D.checking = true; D.checkMsg = `Asking 30 countries for ${host}.`; if (S.view === "events") S.view = "both"; sync(); paint();
    try { const rows = await net.checkSite(host, r => { D.check = r; paint(); }) || D.check || []; const ok = rows.filter(r => r.state === "ok").length, bad = rows.filter(r => r.state !== "ok").map(r => r.name); D.checkMsg = `${host} answered in ${ok} of ${rows.length} places.${bad.length ? " No good answer from " + bad.slice(0, 8).join("; ") + "." : ""}`; } catch (x) { D.checkMsg = x.message === "Failed to fetch" ? "The checking service can't be reached. Try again in a minute." : x.message; }
    D.checking = false; lastPanel = ""; paint();
  });
  const tick = () => $("#clock").textContent = new Date().toISOString().slice(11, 19) + " UTC"; tick(); setInterval(tick, 1000);
  sync();
}
function dialog(title, html) { const d = $("#dlg"); d.innerHTML = `<button class="plain close" data-close="dlg">Close</button><h2>${title}</h2>${html}`; d.showModal(); }
const a = (n, u) => `<a href="${u}" ${ext}>${n}</a>`;
const HOW = `<p>Each country gets 0 to 100 points, added up from what the feeds show. Open any country to see exactly where its points come from.</p>
<table class="tbl"><tr><td>Conflict</td><td>up to 60</td></tr><tr><td>Disasters and accidents</td><td>up to 30</td></tr><tr><td>Internet disruption</td><td>up to 20</td></tr><tr><td>Prediction markets</td><td>up to 15</td></tr><tr><td>Disease</td><td>up to 8</td></tr></table>
<h3>Conflict</h3><p>A war with 10,000 or more deaths this year or last adds 36 points, and one with 1,000 or more adds 20. Reports from the past three days add up to 27 more. Deadlier and newer reports count for more.</p>
<h3>Prediction markets</h3><p>The chance of an invasion, strike or broken ceasefire, restated as a chance over 30 days so short and long bets compare fairly.</p>
<h3>Levels</h3><p>60 or more is severe, 35 is serious and 15 is watch. Below that is low.</p>
<h3>Change in a day</h3><p>Compares today's sources with the same sources 24 hours ago. Live headlines are left out of this, because older ones aren't always available.</p>
<h3>What this can't do</h3><p>It measures what gets reported in English, so quiet or under-covered crises score too low. It doesn't know a country's ability to cope. Your filters don't change it. Don't use it to decide if somewhere is safe to visit. Use your government's travel advice.</p>`;
const ABOUT = `<p><strong>This isn't an official warning service.</strong> Feeds can be late, wrong or missing. In an emergency, follow your local authorities.</p>
<h3>Disasters</h3><p>${a("USGS", "https://earthquake.usgs.gov")}, ${a("GDACS", "https://www.gdacs.org")} (European Commission and UN), ${a("NASA EONET", "https://eonet.gsfc.nasa.gov")}, ${a("US National Weather Service", "https://www.weather.gov")}, ${a("WHO", "https://www.who.int/emergencies/disease-outbreak-news")} and ${a("NOAA", "https://www.swpc.noaa.gov")}. Planned burns are left out.</p>
<h3>Conflict and incidents</h3><p>${a("Wikipedia's current events", "https://en.wikipedia.org/wiki/Portal:Current_events")} and ${a("list of armed conflicts", "https://en.wikipedia.org/wiki/List_of_ongoing_armed_conflicts")} (CC BY-SA 4.0), plus headlines posted by news organisations on Bluesky. Software reads each headline to work out the place and type, and it sometimes gets them wrong. Shading marks the main country in each war with 1,000 or more combat deaths this year or last.</p>
<h3>How serious</h3><p>Severe means a red GDACS alert, a magnitude 7 or higher earthquake, a report of 40 or more deaths, or a tornado, flash flood or tsunami warning. Serious means an orange alert, magnitude 5.8 or higher, 10 or more deaths, or several outlets covering the same place.</p>
<h3>Analysis</h3><p>The briefing and ratings come from fixed rules, not from AI or an analyst. Betting odds come from ${a("Polymarket", "https://polymarket.com")} and are here for information, not as a suggestion to bet. The pizza index is a joke with a chart.</p>
<h3>Internet</h3><p>${a("IODA", "https://ioda.inetintel.cc.gatech.edu")} at Georgia Tech detects drops by country and region. Copyright Georgia Tech Research Corporation. ${a("Cloudflare", "https://www.cloudflarestatus.com")} reports on its own locations. Cloud regions are contacted from your browser, so a failure can also mean a problem between you and them. Site checks run on ${a("Globalping", "https://globalping.io")}.</p>
<h3>Your privacy</h3><p>No accounts, cookies or analytics here. Your browser talks to each source directly, so those services see your IP address, as with any website you visit. Your filters are saved on this device only.</p>
<h3>Map</h3><p>${a("MapLibre", "https://maplibre.org")}, ${a("OpenFreeMap", "https://openfreemap.org")}, ${a("OpenStreetMap", "https://www.openstreetmap.org/copyright")}, ${a("Natural Earth", "https://www.naturalearthdata.com")}, ${a("OurAirports", "https://ourairports.com")} and ${a("RainViewer", "https://www.rainviewer.com")}. Borders are the map maker's and don't imply a position on any dispute.</p>`;

controls();
try { await geo.loadGeo(); makeMap(); start(); }
catch (e) { console.error(e); $("#panel").innerHTML = `<p class="empty">The map couldn't start: ${esc(e.message)}. Reload the page to try again.</p>`; }
