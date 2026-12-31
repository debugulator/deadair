// The order everything is worked out in: feeds become events, then stories, then ratings, links and warnings.
import { D, HEALTH, now } from "../core/state.js";
import { mergeEvents } from "./merge.js";
import { groupReports, eventOf } from "./incidents.js";
import { quietSpots } from "./quiet.js";
import { stories } from "./stories.js";
import { rate, plantsAtRisk, chokepoints, brief } from "./analysis.js";
import { rateRegions } from "./regional.js";
import { links, activity } from "./relations.js";
import { pressure } from "./home.js";
import { lasting } from "./blueprint.js";

/** Work out one thing. If it fails, the last good answer stays, so one strange record can't freeze the whole page. The feed status says so until it works again. */
export function keep(name, run) {
  const id = "calc-" + name;
  try {
    D[name] = run();
    delete HEALTH[id];
  } catch (e) {
    console.error("working out " + name, e);
    HEALTH[id] = {
      name: `Working out ${CALLED[name] || name}`,
      state: "bad",
      why: "Failed, so this is an older answer",
    };
  }
}
const CALLED = { quiet: "quiet spots", regional: "regional ratings", home: "warning signs", near: "nuclear plants near danger", chokes: "shipping chokepoints", brief: "the briefing" }; // prettier-ignore
const reports = () => [...D.reports.wiki, ...D.reports.news];

/** Outages people are reporting, as events. The same sentence counts once. */
function outages() {
  const told = new Set();
  return [...D.reports.news, ...D.reports.wiki]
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
}

let grouped = "";
let rested = 0; // when headlines may be grouped again
/** Work out everything from the latest feeds. Returns how many milliseconds to wait before asking again, when something was put off. */
export function think() {
  keep("events", () => {
    const { usgs, gdacs, eonet, nws, eccc, bc, who, declared, national, relay, ifrc } = D.feeds;
    const eu = Object.values(national || {}).flat();
    const more = Object.values(relay?.events || {}).flat();
    const told = groupReports([...D.reports.news, ...D.reports.wiki], D.wars);
    return mergeEvents([usgs, gdacs, eonet, nws, eccc, bc, eu, more, who, declared, ifrc, told].map(x => x || [])); // earlier ones win
  });
  keep("quiet", () => quietSpots(D, D.events, outages()));
  // Grouping headlines is the slowest step. It's skipped until one arrives, an event changes, or a minute passes, and it never takes up more than a twentieth of the time.
  const { news } = D.reports;
  const sign = [news.length, news.at(-1)?.url, D.events.length, D.shared.length, Math.floor(Date.now() / 6e4)].join();
  const t = performance.now();
  const due = sign !== grouped;
  if (due && t >= rested) {
    grouped = sign;
    keep("stories", () => stories(news, { events: D.events, shared: D.shared }));
    const end = performance.now();
    rested = end + Math.max(1000, (end - t) * 20);
  }
  judge();
  return due && sign !== grouped ? rested - t : 0;
}

/** Rate and link what is already known, for the moment being looked at. */
export function judge() {
  const t = now();
  keep("ratings", () => rate(D, t));
  keep("regional", () => rateRegions(D, t));
  keep("links", () => links(reports(), t, 7, eventOf(D.events)));
  keep("activity", () => activity(D.links, D.markets));
  keep("home", () => pressure(reports(), D.quiet, t, 14, false, lasting(D.blueprint)));
  keep("near", () => plantsAtRisk(D.plants, D.events, D.quiet, t));
  keep("chokes", () => chokepoints(D.events, D.markets, t));
  keep("brief", () => brief(D, t));
}
