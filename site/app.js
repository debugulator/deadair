// Starts everything: the opening screen, the map, the feeds and the controls.
import { NAME } from "./config.js";
import { S, D, HEALTH, on } from "./core/state.js";
import { html, render } from "./core/html.js";
import { loadGeo, norm } from "./core/geo.js";
import { startFeeds } from "./feeds/schedule.js";
import { think, judge } from "./intel/pipeline.js";
import { makeMap, radar } from "./ui/map.js";
import { initSearch } from "./ui/search.js";
import { splash, clear } from "./ui/splash.js";
import { watch } from "./ui/alerts.js";
import { paint, later, isLive } from "./ui/paint.js";
import { change, openIt, run, split } from "./ui/actions.js";
import { listen } from "./ui/input.js";
import { readHash, tryPending, follow } from "./ui/route.js";

const $ = s => document.querySelector(s);
document.title = document.title.replace(/^[^:]+/, NAME);
$("#name").textContent = NAME;
// Pages can be framed by other sites because the host can't send a header to stop it. Refuse to run if that happens.
if (window.top !== window.self) {
  document.body.textContent = "Open this page directly to use it.";
  throw new Error("framed");
}

on("data", () => {
  later();
  setTimeout(tryPending, 200);
});
on("time", () => {
  judge();
  paint();
});
on("radar", () => S.layers.includes("radar") && radar());
on("health", () => {
  const h = Object.values(HEALTH);
  const bad = h.filter(x => x.state === "bad" || x.odd).length;
  const wait = h.filter(x => x.state === "wait").length;
  const ok = h.length - bad - wait;
  $(".lamp").className = "lamp " + (bad > h.length / 2 ? "bad" : bad ? "part" : wait ? "" : "good");
  $("#health span").textContent = `${ok} of ${h.length} feeds`;
  $("#health").setAttribute("aria-label", `${ok} of ${h.length} feeds live. Show status`);
});

splash(isLive);
listen();
follow();
initSearch(run);
readHash();
change();
try {
  await loadGeo();
  D.plants = (await fetch("data/nuclear.json").then(r => r.json())).map(([name, cc, lon, lat, mw], i) => ({
    id: `${cc}-${norm(name).replace(/ /g, "-") || i}`,
    name,
    cc,
    lon,
    lat,
    mw,
  }));
  // The map needs 3D graphics. Without them, everything else still works.
  try {
    makeMap(r => openIt(r));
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
  startFeeds(later);
  if (S.split) split(true);
  setInterval(later, 30000);
  watch();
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
