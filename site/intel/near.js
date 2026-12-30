// "Near you": what's worth knowing about one place. A row of plain checks, the bigger stories that could reach it, and local news.
// A check says "none" when nothing can be measured, so silence is never passed off as calm.
import { LOCAL } from "../config.js";
import { DAY, ago, plural } from "../core/time.js";
import { ctry, findPlace, holds, km, norm } from "../core/geo.js";
import { areaAt } from "../core/areas.js";
import { describe } from "./incidents.js";
import { naming } from "./naming.js";
import { grave, soft } from "./stories.js";

const CLOSE = 161; // km, or 100 miles
const FAR = 805;
/** Distances in the units people there use. */
const miles = place => place.cc === "US";
export const far = (d, place) => {
  if (miles(place)) return plural(Math.max(1, Math.round(d / 1.609)), "mile");
  return `${d < 100 ? Math.max(1, Math.round(d)) : Math.round(d / 10) * 10} km`;
};
const WAYS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const rad = Math.PI / 180;
export function way(a, b) {
  const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
  const x =
    Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
    Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
  return WAYS[Math.round(((Math.atan2(y, x) / rad + 360) % 360) / 45) % 8];
}
const nearest = (place, l) => l.map(x => ({ x, d: km(place, x) })).sort((a, b) => a.d - b.d)[0] || null;
/** The state or province a place is in, once the borders are loaded. */
export const areaOf = place => areaAt(place.lon, place.lat, { cc: place.cc, reach: 40 });
const land = place => {
  const n = ctry.get(place.cc)?.name || "this country";
  return /^(United|Netherlands|Philippines|Democratic|Dominican|Czech|Central African|Maldives|Bahamas)/.test(n)
    ? "the " + n
    : n;
};
const cap = s => s[0].toUpperCase() + s.slice(1);

function quakes({ place, here }) {
  const l = here?.data?.quakes;
  const name = "Earthquakes";
  if (!l) return { name, state: "none", say: here?.busy ? "Checking" : "Can’t check right now" };
  const within = far(CLOSE, place);
  if (!l.length)
    return {
      name,
      state: "ok",
      say: "None this week",
      more: `Within ${within}.${miles(place) ? "" : " Weak ones outside the US may be missing."}`,
    };
  const top = l.reduce((a, b) => (b.mag > a.mag ? b : a));
  const last = l[0];
  const at = `${far(km(place, last), place)} ${way(place, last)}`;
  return {
    name,
    state: top.mag >= 5 && Date.now() - top.time < 2 * DAY ? "alert" : top.mag >= 4 ? "look" : "ok",
    say: `${l.length} this week, ${l.length > 1 ? "the strongest" : "at"} magnitude ${top.mag.toFixed(1)}`,
    more: `Within ${within}. The latest was magnitude ${last.mag.toFixed(1)}, ${at}, ${ago(last.time)}.`,
    url: top.url,
  };
}
function fires({ place, D, blind }) {
  const name = "Wildfires";
  if (blind("eonet", "gdacs")) return { name, state: "none", say: blind("eonet", "gdacs") };
  const n = nearest(
    place,
    D.events.filter(e => e.cat === "fire" && !e.rough),
  );
  if (!n || n.d > FAR)
    return { name, state: "ok", say: `None listed within ${far(FAR, place)}`, more: "Small fires may not be listed." };
  return {
    name,
    state: n.d < 40 ? "alert" : n.d < CLOSE ? "look" : "ok",
    say: `Nearest is ${far(n.d, place)} ${way(place, n.x)}`,
    more: `${n.x.title}. Small fires may not be listed.`,
    ref: "event:" + n.x.id,
  };
}
function emergencies({ place, D, area, blind }) {
  const name = "States of emergency";
  if (place.cc !== "US" && place.cc !== "CA")
    return { name, state: "none", say: "Not tracked here", more: "This site only follows them in the US and Canada." };
  if (!D.feeds.declared) return { name, state: "none", say: blind("declared") || "Checking" };
  const on = D.feeds.declared.filter(e => !e.declared.ended);
  const own = area && on.filter(e => e.place.split(", ").includes(area.name));
  const others = on.filter(e => e.cc === place.cc && !e.declared.local && !own?.includes(e));
  const kind = place.cc === "US" ? "state" : "province";
  const more = others.length
    ? `${plural(others.length, `other ${kind}`)} ${others.length === 1 ? "has" : "have"} one.`
    : `No other ${kind} has one either.`.replace(own?.length ? " either" : "", "");
  if (own?.length)
    return {
      name,
      state: own.some(e => !e.declared.local) ? "alert" : "look",
      say: own[0].title.replace(/^State of emergency/, "In force"),
      more,
      ref: "event:" + own[0].id,
    };
  return {
    name,
    state: "ok",
    say: `None found${area ? ` in ${area.name}` : ""}`,
    more,
    ref: others.length ? "soe:all" : "",
  };
}
/** Attacks, shootings, crashes and accidents in the news, with a known spot close by. Threats and protests aren't counted. */
function violence({ place, D, blind }) {
  const name = "Violence and accidents";
  if (blind("news")) return { name, state: "none", say: blind("news") };
  const l = D.events
    .filter(e => e.items && !e.rough && ["conflict", "incident"].includes(e.cat) && km(place, e) < CLOSE)
    .flatMap(e => (e.incidents || [e.items]).map(s => ({ e, d: describe(s, e.cat) })))
    .filter(x => Date.now() - x.d.last < 3 * DAY && !["tension", "emergency"].includes(x.d.type))
    .sort((a, b) => b.d.deaths - a.d.deaths || b.d.last - a.d.last);
  if (!l.length)
    return {
      name,
      state: "ok",
      say: `No major ones in the news`,
      more: `Within ${far(CLOSE, place)}, in the past three days. Smaller local incidents may not show.`,
    };
  const [x] = l;
  return {
    name,
    state: x.d.type === "foreign" || x.d.type === "strike" || x.d.deaths >= 10 ? "alert" : "look",
    say: naming(x.d, x.e.place, x.e.rough),
    more: `${far(km(place, x.e), place)} ${way(place, x.e)}, first reported ${ago(x.d.first)}.${l.length > 1 ? ` ${plural(l.length - 1, "other")} within ${far(CLOSE, place)}.` : ""}`,
    ref: "event:" + x.e.id,
  };
}
const SHUT = new Set(["DE", "TW"]); // closed every reactor after the list of plants was made
function plants({ place, D }) {
  const name = "Nuclear plants";
  const n = nearest(place, D.plants);
  if (!n) return null;
  const risky = D.near.find(x => km(place, x.plant) < 2 * CLOSE);
  if (risky)
    return {
      name,
      state: "look",
      say: `Danger reported near ${risky.plant.name}`,
      more: `The plant is ${far(km(place, risky.plant), place)} ${way(place, risky.plant)}.`,
      ref: "plant:" + risky.plant.id,
    };
  return {
    name,
    state: "ok",
    say: "Nothing dangerous near one",
    more: `The closest is ${n.x.name}, ${SHUT.has(n.x.cc) ? "now shut down, " : ""}${far(n.d, place)} ${way(place, n.x)}.`,
    ref: "plant:" + n.x.id,
  };
}
function space({ D, blind }) {
  const name = "Space weather";
  if (!D.space) return { name, state: "none", say: blind("space") || "Checking" };
  const top = Math.max(D.space.radio, D.space.radiation, D.space.geomagnetic);
  return top
    ? {
        name,
        state: top >= 3 ? "look" : "ok",
        say: `Active, level ${top} of 5`,
        more: top >= 3 ? "Radio, GPS or power could be affected." : "Too weak to matter for most people.",
      }
    : { name, state: "ok", say: "Quiet", more: "No solar storm that would affect power or radio." };
}
function rating({ place, D, area }) {
  const whole = D.ratings.find(r => r.cc === place.cc);
  const r = area && D.regional.find(x => x.id === area.id);
  const nation = whole
    ? `${cap(land(place))} is rated ${whole.score}, ${whole.level.name.toLowerCase()}.`
    : `Nothing is adding to ${land(place)}’s rating.`;
  const name = area ? `${area.name}’s risk rating` : "Risk rating";
  if (!area)
    return {
      name,
      state: whole?.level.sev >= 2 ? "look" : "ok",
      say: whole ? `${whole.score}, ${whole.level.name.toLowerCase()}` : "Nothing is adding to it",
      more: nation,
      ref: "country:" + place.cc,
    };
  return {
    name,
    state: r?.level.sev >= 3 ? "alert" : r?.level.sev ? "look" : "ok",
    say: r?.score ? `${r.score}, ${r.level.name.toLowerCase()}` : "Nothing is adding to it",
    more: nation,
    ref: "region:" + area.id,
  };
}
function internet({ place, D, area, blind }) {
  const name = "Internet outages";
  const q = D.quiet.find(
    x =>
      !x.known &&
      x.cc === place.cc &&
      (x.signals.some(s => s.whole) || (area && x.name.split(",")[0] === area.name) || (x.lat && km(place, x) < CLOSE)),
  );
  const pop = nearest(
    place,
    D.pops.filter(p => p.lat),
  );
  const site =
    pop && pop.d < 500
      ? `Cloudflare’s site in ${pop.x.name.split(",")[0]} is ${pop.x.state === "ok" ? "working" : "having trouble"}.`
      : "";
  if (q)
    return {
      name,
      state: "look",
      say: `${q.name.split(",")[0]} went quiet`,
      more: `${ago(q.since)}. ${site}`,
      ref: "quiet:" + q.id,
    };
  if (blind("ioda"))
    return {
      name,
      state: "none",
      say: blind("ioda"),
      more: `${blind("ioda") === "Checking" ? "" : "The outage detector isn’t answering. "}${site}`,
    };
  return { name, state: "ok", say: "No drop detected", more: site };
}
const power = () => ({
  name: "Power cuts",
  state: "none",
  say: "Not tracked",
  more: "No free source covers every utility. Check with yours.",
});

const ORDER = { alert: 0, look: 1, ok: 2, none: 3 };
/** Every check, with what needs attention first. blind(ids) gives what to say when none of those feeds works, or null. */
export function checks(place, D, blind) {
  const x = { place, D, blind, area: areaOf(place), here: D.here };
  return [quakes, fires, emergencies, violence, plants, space, rating, internet, power]
    .map(f => f(x))
    .filter(Boolean)
    .sort((a, b) => ORDER[a.state] - ORDER[b.state]);
}

/** Whether a place is inside a warning that comes with an outline or a list of regions, or null when it doesn't say. */
const inside = (e, place, region) =>
  e.outline
    ? holds(e.outline, place.lon, place.lat)
    : e.regions && region
      ? e.regions.some(r => norm(r) === norm(region.name))
      : null;
/** Official warnings near a place outside the US and Canada. Some come with an outline or a list of regions, and then it's known whether the place is inside. */
export const listed = (place, D) =>
  [...Object.values(D.feeds.national || {}), D.feeds.relay?.events.meteoalarm || []]
    .flat()
    .map(e => ({ e, here: inside(e, place, areaOf(place)) }))
    .filter(({ e, here }) => e.warning && e.cc === place.cc && (here || e.rough || km(place, e) < 2 * CLOSE))
    .map(({ e, here }) => {
      const until = e.until ?? Date.parse(e.facts?.find(([k]) => k === "Ends")?.[1]);
      return {
        id: e.id,
        title: e.title,
        where: [e.place.replace(/, [^,]+$/, "")],
        sev: e.sev,
        from: e.from ?? e.time,
        until: Number.isFinite(until) ? until : Date.now() + DAY,
        open: !Number.isFinite(until),
        here: !!here,
        url: e.url,
      };
    });
const READ = new Set(["NL", "DE", "GB", "SE", "NO", "IE", "AT", "PT", "PL", "IT", "BR", "JP", "HK"]);
/** Whether official warnings can be read for a country: for the exact spot, only nearby, or not at all. */
export const covered = (cc, D) =>
  cc === "US" || cc === "CA" ? "exact" : READ.has(cc) || D?.feeds.relay?.warned.includes(cc) ? "nearby" : "";

// Why a story far away could matter here. The first that fits is given as the reason, and a story with none isn't shown.
const EFFECT = [
  [/\b(airspace|flights?|airlines?|airports?|faa)\b/i, "Could affect flights."],
  [
    /\b(oil|fuel|gasoline|petrol|gas prices|tankers?|hormuz|pipeline|energy facilities)\b/i,
    "Could affect fuel prices.",
  ],
  [/\b(outbreak|epidemic|pandemic|virus|measles|ebola|cholera)\b/i, "Outbreaks can spread."],
  [
    /\b(hack(?:ed|ers|ing)?|data breach|cyber[- ]?attacks?|ransomware|outage|security flaws?)\b/i,
    "Could affect online services you use.",
  ],
  [
    /\b(tariffs?|export (?:rules|controls|curbs)|chip rules|sanctions|trade war|shipping)\b/i,
    "Could affect prices and trade.",
  ],
];
export function reaches(place, D, n = 4) {
  const area = areaOf(place);
  const me = "c:" + place.cc;
  const foes = new Set(
    D.links
      .filter(l => l.type !== "diplomatic" && (l.from === me || l.to === me))
      .map(l => (l.from === me ? l.to : l.from).slice(2)),
  );
  const local = s =>
    s.place && !s.place.rough && (km(place, s.place) < CLOSE || (area && s.place.name.startsWith(area.name + ",")));
  return D.stories
    .filter(s => !local(s) && s.outlets.length > 1)
    .flatMap(s => {
      const text =
        s.title +
        " " +
        s.items
          .slice(0, 12)
          .map(i => i.text)
          .join(" ");
      const at = s.place;
      const why =
        at?.cc === place.cc
          ? at.rough
            ? `Affects ${land(place)} as a whole.`
            : `In ${land(place)}, ${far(km(place, at), place)} ${way(place, at)}.`
          : at && foes.has(at.cc) && s.kind === "conflict"
            ? `${cap(land(place))} is involved.`
            : EFFECT.find(([re]) => re.test(s.title))?.[1] || (at ? "" : EFFECT.find(([re]) => re.test(text))?.[1]);
      return why ? [{ s, why }] : [];
    })
    .sort((a, b) => b.s.outlets.length - a.s.outlets.length)
    .slice(0, n);
}
// Things people nearby would act on, as opposed to books, restaurants and sport.
const USEFUL =
  /\b(storms?|floods?|flooding|tides?|outages?|power|fires?|firefighters|police|sheriff|shoot\w*|shot|stabb\w*|crash\w*|roads?|highway|freeway|ferr(?:y|ies)|bridge|transit|trains?|airport|clos(?:ed|ure|ures|ing)|evacuat\w*|emergency|water|wind|snow|ice|quake|earthquake|burglar\w*|robber\w*|arrest\w*|killed|dead|died|missing|hospitals?|outbreak|recall|smoke|landslide|power lines|curfew|protest\w*)\b/i;
const FLUFF =
  /\b(books?|restaurants?|recipes?|acquires?|seahawks|mariners|kraken|sounders|storm (?:beat|win)|reign|coach|season|draft|playoffs?|film|movie|concert|review)\b/i;
/** Headlines about a place: posts by newsrooms there, and others that name it. */
export function localNews(place, D, now = Date.now(), n = 5) {
  const area = areaOf(place);
  const town = new RegExp(
    `(?<![\\p{L}])${place.name.replace(/[^\p{L}\p{N} '’.-]/gu, "").replace(/\./g, "\\.")}(?![\\p{L}])`,
    "u",
  );
  const told = new Set();
  return D.reports.news
    .filter(r => {
      if (
        now - r.time > 2 * DAY ||
        r.time > now ||
        !r.text ||
        soft(r.text) ||
        FLUFF.test(r.text) ||
        !(USEFUL.test(r.text) || grave(r.text))
      )
        return false;
      const at = findPlace(r.text);
      const home = LOCAL[r.outlet] && km(place, { lat: LOCAL[r.outlet][0], lon: LOCAL[r.outlet][1] }) < CLOSE;
      const national = r.home === place.cc && ctry.get(place.cc)?.pop < 40e6; // in a smaller country, national news is local enough
      const there = at && !at.rough && (km(place, at) < 80 || (area && at.name.split(",")[0] === area.name));
      const elsewhere = at && !there && (at.cc !== place.cc || !at.rough);
      return (
        (there || (place.name.length > 4 && town.test(r.text) && !elsewhere) || ((home || national) && !elsewhere)) &&
        !told.has(r.text) &&
        told.add(r.text)
      );
    })
    .sort((a, b) => b.time - a.time)
    .slice(0, n);
}
