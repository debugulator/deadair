// Emergencies declared by US states and Canadian provinces, plus official alerts from both countries.
// No agency lists every governor's declaration, so these are found in news articles people link to on Bluesky, and need more than one site, or a trusted one, behind them.
import { regionPoint } from "../core/geo.js";
import { store } from "../core/state.js";
import { OUTLETS, STATES, TRUSTED } from "../config.js";
import { getJSON, cut, middle } from "./sources.js";

const DAY = 864e5;
const H = 36e5;
const wait = ms => new Promise(r => setTimeout(r, ms));
const NAMES = Object.entries(STATES)
  .flatMap(([cc, s]) => s.split("|").map(x => ({ cc, code: x.slice(0, 2), name: x.slice(3) })))
  .sort((a, b) => b.name.length - a.name.length);
const SAYS =
  /\b(?:state of (?:[\w-]+ ){0,2}emergency|disaster emergency|emergency (?:declaration|proclamation)|declares? (?:an? )?(?:[\w-]+ )?emergency)\b/i;
const DOES =
  /\b(declar\w+|issu(?:es|ed)|proclaim\w*|signs?|signed|extend\w*|expand\w*|renew\w*|announc\w+|activat\w+|under|now in effect|enacts?|joins)\b/i;
const ENDS =
  /\b(?:lifts?|lifted|ends?|ended|ending|terminat\w+|rescind\w*|cancel\w*)\b[^.]{0,50}\bemergency\b|\bemergency\b[^.]{0,30}\b(?:is lifted|lifted|has ended|ended|is over|expired|terminated|rescinded)\b/i;
const ASKS =
  /\?|\b(what (?:happens|to know|is|you|new|the president|it means)|if (?:he|she|trump)|could|would|should|calls? (?:on|for)|urg(?:e|es|ed|ing)|demand\w*|asks?|asking|consider\w*|push(?:es|ing)?|wants?|requests?|seeks?|plead\w*|how|why|opinion|explain\w*|status|rally|(?:\d+|ten|five|two) years?|president|trump|biden|national emergency|anniversary)\b/i;
const CAUSES = [
  [
    "cyber",
    /\b(cyber\w*|cyber[- ]attacks?|hack\w*|ransomware|data breach|ai[- ](?:driven|powered) (?:cyber|attack)\w*)\b/i,
    "cyberattacks",
    "incident",
  ],
  ["tornado", /\btornado(?:es)?\b/i, "tornadoes", "storm"],
  ["hurricane", /\b(hurricane|tropical storm|typhoon)\b/i, "a hurricane or tropical storm", "storm"],
  ["fire", /\b(wild ?fires?|bush ?fires?|fires?)\b/i, "wildfires", "fire"],
  [
    "storm",
    /\b(storms?|nor[’'‘]?easter|snow\w*|ice|blizzard|winter weather|wind\w*|tides?|heavy rain\w*|atmospheric river)\b/i,
    "storms",
    "storm",
  ],
  ["flood", /\b(flood\w*|landslides?|mudslides?)\b/i, "flooding", "flood"],
  ["quake", /\bearthquakes?\b/i, "an earthquake", "quake"],
  ["blast", /\b(explosions?|detonat\w+|munitions|chemical|spill|derail\w*)\b/i, "an explosion or spill", "incident"],
  [
    "outage",
    /\b(power (?:outages?|failure|cuts?)|blackouts?|generators?|without power|outages?)\b/i,
    "power outages",
    "incident",
  ],
  ["water", /\b(water|drought)\b/i, "water supply", "incident"],
  ["health", /\b(outbreak|measles|virus|opioid\w*|overdose\w*|drugs?|health)\b/i, "public health", "incident"],
  [
    "unrest",
    /\b(protests?|riots?|unrest|violence|crime|shooting|immigration|ice raids?)\b/i,
    "unrest or crime",
    "incident",
  ],
];
const WEATHER = new Set(["tornado", "hurricane", "storm", "flood"]);
const LAPSE = c => (WEATHER.has(c) ? 14 : 30); // days to assume one lasts when nobody says it ended
const LOCAL =
  /\b(county|counties|city|town|village|borough|parish|hamlet|first nations?|cree nation|tribe|tribal|band|municipal\w*|district|local (?:state of )?emergency|state of local emergency|mayor|council)\b/i;
const STATEWIDE =
  /\b(governor|gov\.?|premier|statewide|province[- ]?wide|provincial|territorial|lieutenant governor|state of disaster emergency)\b/i;
const SHORT =
  /^(bit\.ly|dlvr\.it|youtu\.be|(?:m\.)?youtube\.com|share\.google|reddit\.com|t\.co|buff\.ly|ow\.ly|trib\.al|x\.com|twitter\.com|facebook\.com|instagram\.com|(?:share\.)?newsbreak\.com|news\.google\.com|msn\.com|(?:news\.)?yahoo\.com|lnkd\.in|flip\.it|tiktok\.com)$/;
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

/** The state or province a headline is about. The first one named wins, so "Kansas joins Missouri" is about Kansas. */
export function stateOf(text) {
  const t = text.replace(
    /\b(Kansas City|New York Times|Washington Post|Washington,? D\.?C\.?|Lake Ontario|Virginia Beach)\b/g,
    " ",
  );
  let best = null;
  for (const s of NAMES) {
    const i = t.search(new RegExp(`\\b${s.name}\\b`));
    if (i >= 0 && (!best || i < best.i) && !(best && best.i <= i && best.i + best.name.length > i)) best = { ...s, i };
  }
  if (best) return best;
  const m = /\b([A-Z])\.?([A-Z])\.?\s+(?:Gov|governor|Governor|State|state|declares|issues)\b/.exec(t);
  return (m && NAMES.find(s => s.code === m[1] + m[2])) || null;
}
const causeOf = (...texts) => {
  for (const t of texts) {
    const c = CAUSES.find(([, re]) => re.test(t || ""));
    if (c) return c;
  }
  return ["other", null, "", "incident"];
};
/** An end date given in words, such as "in effect through March 31". */
export function untilOf(text, since) {
  const m =
    /\b(?:emergency|order|effect|declaration|remains?)\b[^.]{0,80}\b(?:through|until|expires?(?: on)?|expiring)\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+(\d{1,2})(?:,?\s+(20\d\d))?/i.exec(
      text,
    ) ||
    /\b(?:expires?|through|until)\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+(\d{1,2}),?\s+(20\d\d)\b[^.]{0,40}\bemergency\b/i.exec(
      text,
    );
  if (!m) return null;
  const on = y => Date.UTC(y, MONTHS.indexOf(m[1].toLowerCase()), +m[2], 23, 59);
  const y = +m[3] || new Date(since).getUTCFullYear();
  const t = on(y) < since && !m[3] ? on(y + 1) : on(y);
  return t > since && t - since < 370 * DAY ? t : null;
}
const STATION = /^[wk][a-z]{2,3}(?:tv|radio|\d{1,2})?\.(?:com|org)$/;
const JUNK = /\.(?:buzz|cyou|xyz|page|top|icu|click|shop|online|site|live)$|\.(?:blogspot|wordpress|substack)\.com$/; // US stations use call signs, such as ktla.com
export const trusted = s =>
  /(^|\.)gov$|\.gov\.\w+$|(^|\.)gc\.ca$|(^|\.)gov\.\w\w\.ca$|(^|\.)gov\.\w\w$/.test(s) ||
  Object.hasOwn(OUTLETS, s) ||
  TRUSTED.includes(s);

/** What one linked article says: {st, local, cause, ends, who}, or null when it isn't a declaration in either country. */
export function readDeclaration({ title, text = "", about = "" }) {
  const ends = ENDS.test(title);
  if (
    !SAYS.test(title) ||
    (!ends && !DOES.test(title)) ||
    ASKS.test(title.replace(/\b[Ss]tate of [Ee]mergency [Ss]tatus\b/, ""))
  )
    return null;
  const st = stateOf(title) || stateOf(text) || stateOf(about);
  if (!st) return null;
  const lead = title.split(/;\s+/).find(x => SAYS.test(x)) || title;
  const subject = lead
    .split(/\b(?:declares?|declared|issues?|issued|proclaims?|extends?|lifts?|under|ends?)\b/i)[0]
    .trim();
  const named = stateOf(subject);
  const own = /\b([A-Z][\w'’.-]+(?: [A-Z][\w'’.-]+){0,3} (?:First Nation|Cree Nation|County|Parish|Tribe))\b/.exec(
    title,
  )?.[1];
  const whole = new RegExp(
    `^(?:BREAKING\\W+|UPDATE\\W+)?(?:The )?(?:${st.name}|${st.code}|State of ${st.name})$`,
    "i",
  ).test(subject);
  const local =
    STATEWIDE.test(title) || whole
      ? false
      : LOCAL.test(title) ||
        (!!subject && !named && !/^(state of|[a-z])/i.test(subject.replace(/^(The|A|An) /, "").slice(0, 8))) ||
        (!!subject && !named && /^[A-Z]/.test(subject) && !/\b(state|emergency|storm)\b/i.test(subject));
  // "Sherrill declares a state of emergency" names a governor, not a town.
  const person =
    local &&
    !own &&
    !named &&
    !LOCAL.test(title) &&
    ((st.cc === "US" && /^[\w'’-]+$/.test(subject.replace(/^(?:BREAKING|UPDATE|JUST IN)\W+/i, ""))) ||
      new RegExp(
        `\\b(?:Gov\\.?|Governor|Premier)\\s+(?:[\\w.-]+\\s+){0,2}${subject.match(/[\w-]+$/)?.[0] || "-"}\\b`,
        "i",
      ).test(text + " " + about));
  if (person) return { st, local: false, cause: causeOf(title, text, about), ends, who: "" };
  return {
    st,
    local,
    cause: causeOf(title, text, about),
    ends,
    who: local
      ? own || (!named && subject.length < 40 ? subject.replace(/^(?:BREAKING|UPDATE|Watch)\W+/i, "") : "")
      : "",
  };
}

/** Join articles into declarations: [{st, local, cause, who, since, last, until, ended, sources, items}]. */
export function declarations(articles, now = Date.now()) {
  const open = new Map();
  const out = [];
  const list = articles
    .map(a => ({ a, d: readDeclaration(a) }))
    .filter(x => x.d)
    .sort((x, y) => x.a.time - y.a.time);
  for (const { a, d } of list) {
    const [cause] = d.cause;
    const fam = WEATHER.has(cause) ? "weather" : cause;
    const key = [d.st.cc, d.st.code, d.local, fam].join();
    if (d.ends) {
      const hit =
        open.get(key) ||
        (cause === "other" &&
          [...open.values()].filter(o => o.st.code === d.st.code && o.st.cc === d.st.cc && o.local === d.local).at(-1));
      if (hit && a.time > hit.since) {
        hit.ended ??= a.time;
        hit.items.push(a);
      }
      continue;
    }
    let o = open.get(key);
    // A headline that gives no reason is about the emergency already known there, and the reverse.
    if (!o) {
      const same = [...open.values()].filter(
        x =>
          x.st.code === d.st.code &&
          x.st.cc === d.st.cc &&
          x.local === d.local &&
          !x.ended &&
          a.time - x.last < 30 * DAY,
      );
      o = cause === "other" ? same.at(-1) : same.find(x => x.cause[0] === "other");
      if (o && cause !== "other") open.set(key, o);
    }
    // A second storm weeks later is a new declaration. A long-running cyberattack is the same one.
    if (
      !o ||
      (o.ended && a.time - o.ended > 12 * H && !/extend/i.test(a.title)) ||
      (fam === "weather" && a.time - o.last > 6 * DAY)
    ) {
      o = {
        st: d.st,
        local: d.local,
        cause: d.cause,
        who: "",
        since: a.time,
        items: [],
        sources: new Set(),
        until: null,
      };
      open.set(key, o);
      out.push(o);
    }
    o.items.push(a);
    o.last = a.time;
    if (a.source && !JUNK.test(a.source)) o.sources.add(a.source);
    o.who ||= d.who;
    o.until = Math.max(o.until || 0, untilOf([a.title, a.text, a.about].join(". "), o.since) || 0) || null;
    if (o.cause[0] === "other") o.cause = d.cause;
  }
  return out
    .map(o => ({ ...o, sources: [...o.sources].sort((x, y) => trusted(y) - trusted(x)) }))
    .filter(
      o =>
        (o.sources.length > 1 || o.sources.some(trusted)) &&
        (o.ended ? now - o.ended < 3 * DAY : o.until ? o.until > now : now - o.last < LAPSE(o.cause[0]) * DAY),
    );
}
const date = t => new Date(t).toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" });
/** One declaration as a map event. */
const known = s => (/(^|\.)(gov|gc\.ca|gov\.\w\w(\.\w\w)?)$/.test(s) ? 3 : trusted(s) ? 2 : STATION.test(s) ? 1 : 0);
export function toEvent(o, now = Date.now()) {
  const named = o.sources.filter(known).sort((a, b) => known(b) - known(a));
  const good = i => !JUNK.test(i.source || "") && (!named.length || known(i.source || ""));
  const names = named.length ? named : o.sources;
  const more = o.sources.length - Math.min(4, names.length);
  const [cause, , words, cat] = o.cause;
  const land = o.st.cc === "US" ? "United States" : "Canada";
  const at = regionPoint(o.st.cc, o.st.name) || regionPoint(o.st.cc, "#" + o.st.code);
  if (!at) return null;
  const where = o.local ? o.who || "part of " + o.st.name : o.st.name;
  const over = !!o.ended;
  const lead =
    [...o.items]
      .filter(i => (over ? ENDS.test(i.title) : i.source))
      .sort(
        (a, b) =>
          known(b.source || "") - known(a.source || "") ||
          JUNK.test(a.source || "") - JUNK.test(b.source || "") ||
          b.time - a.time,
      )[0] || o.items[0];
  return {
    id: `soe:${o.st.cc}-${o.st.code}-${o.local ? "local-" : ""}${cause}-${new Date(o.since).toISOString().slice(0, 10)}`,
    src: "Emergency declarations",
    cat,
    sev: over || o.local ? 1 : 2,
    cc: o.st.cc,
    ...at,
    title: `${o.local ? "Local" : "State of"} emergency ${over ? "lifted " : ""}in ${where}${words ? ": " + words : ""}`,
    place: `${o.st.name}, ${land}`,
    time: over ? o.ended : o.since,
    began: o.since,
    ongoing: !over,
    url: lead.url,
    declared: {
      local: o.local,
      cause,
      state: o.st.name,
      code: o.st.code,
      sources: o.sources,
      support: o.sources.some(s => /gov|gc\.ca$/.test(s) && trusted(s)) ? 3 : o.sources.length,
      ended: o.ended || null,
      until: o.until,
      since: o.since,
    },
    facts: [
      ["Declared", `${date(o.since)}, or a day or two before`],
      ["Reason", words || "Not clear from the headlines"],
      [
        "Status",
        over
          ? "Reported lifted " + date(o.ended)
          : o.until
            ? "In force until " + date(o.until)
            : "No report that it has ended",
      ],
      ["Found in", names.slice(0, 4).join(", ") + (more > 0 ? ` and ${more} more` : "")],
    ],
    news: (o.items.some(good) ? o.items.filter(good) : [lead])
      .sort((a, b) => b.time - a.time)
      .map(i => ({ text: i.title, url: i.url, outlet: i.source || "a shared link", time: i.time })),
  };
}

const ASK = [
  '"state of emergency" governor',
  '"declares a state of emergency"',
  '"declares state of emergency"',
  '"state of emergency" cyberattack',
  '"state of emergency" storm governor',
  '"state of emergency" flooding governor',
  '"state of emergency" winter',
  '"declared a state of emergency"',
  '"disaster emergency" governor',
  '"state of emergency" Canada',
  '"state of emergency" "First Nation"',
  '"state of emergency" province',
  '"lifts state of emergency"',
  '"ends state of emergency"',
];
/** An article linked in a post, with the site it's on. Link shorteners hide that, so then the poster's own domain is used, if they have one. */
export function article(p) {
  const x = p.embed?.external;
  if (typeof x?.title !== "string" || !/^https?:/.test(x.uri || "") || !SAYS.test(x.title)) return null;
  if (!URL.canParse(x.uri)) return null;
  let site = new URL(x.uri).hostname.replace(/^(www|amp|m)\./, "");
  if (SHORT.test(site)) site = /\.bsky\.social$/.test(p.author?.handle || ".bsky.social") ? "" : p.author.handle;
  return {
    url: x.uri.slice(0, 400),
    title: cut(x.title.replace(/\s+/g, " ").trim(), 200),
    text: cut((p.record?.text || "").replace(/\s+/g, " "), 200),
    about: cut(String(x.description || "").replace(/\s+/g, " "), 260),
    source: site,
    time: Math.min(Date.now(), Date.parse(p.indexedAt) || 0),
  };
}
/** Search for declarations. Articles found earlier are kept on this device, so a failed search loses nothing. */
export async function emergencies() {
  const now = Date.now();
  const kept = new Map(
    store
      .get("emergencies", [])
      .filter(a => (typeof a?.title === "string" && a.time > now - 45 * DAY) || a?.keep > now)
      .map(a => [a.url, a]),
  );
  let ok = 0;
  let why = "";
  for (const q of ASK) {
    const go = () =>
      getJSON(
        `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=100&sort=latest&since=${encodeURIComponent(new Date(now - 35 * DAY).toISOString())}&q=${encodeURIComponent(q)}`,
      );
    try {
      const d = await go().catch(async () => {
        await wait(2500);
        return go();
      });
      ok++;
      for (const p of d.posts || []) {
        const a = article(p);
        if (a && a.time && (!kept.has(a.url) || kept.get(a.url).time > a.time)) kept.set(a.url, a);
      }
    } catch (e) {
      why = e.message;
    }
    await wait(500);
  }
  if (!ok) throw new Error(why || "search isn't answering");
  const list = [...kept.values()].filter(a => a.time > 0);
  const found = declarations(list, now);
  for (const o of found) if (o.until) for (const i of o.items) i.keep = o.until;
  store.set(
    "emergencies",
    list
      .filter(a => readDeclaration(a))
      .sort((a, b) => b.time - a.time)
      .slice(0, 500),
  );
  return found.map(o => toEvent(o, now)).filter(Boolean);
}

/** Environment Canada warnings at its two higher levels, orange and red. Yellow ones are everyday bad weather. */
export async function canadaWeather() {
  const sets = await Promise.all(
    ["orange", "red"].map(c =>
      getJSON(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=300&risk_colour_en=${c}`),
    ),
  );
  return sets.flatMap((s, i) =>
    (s.features || []).flatMap(f => {
      const p = f.properties;
      if (!f.geometry || p.status_en === "ended" || Date.parse(p.expiration_datetime) < Date.now()) return [];
      const [lon, lat] = middle(f.geometry);
      const name = String(p.alert_name_en || "weather warning");
      return [
        {
          id: "eccc:" + f.id,
          src: "Environment Canada",
          cat: "weather",
          sev: i ? 3 : 2,
          title: name[0].toUpperCase() + name.slice(1),
          place: `${p.feature_name_en}, ${p.province}`,
          lon,
          lat,
          cc: "CA",
          time: Date.parse(p.publication_datetime),
          url: "https://weather.gc.ca/warnings/index_e.html",
          note: cut(String(p.alert_text_en || "").replace(/\s+/g, " "), 400),
          facts: [
            ["Level", i ? "Red, the highest" : "Orange"],
            ["Ends", new Date(p.event_end_datetime || p.expiration_datetime).toUTCString().slice(5, 22) + " UTC"],
          ],
        },
      ];
    }),
  );
}
/** Evacuation orders in British Columbia changed in the past 30 days, one entry per event. */
export async function bcEvacuations() {
  const d = await getJSON(
    "https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/Evacuation_Orders_and_Alerts/FeatureServer/0/query?where=1%3D1&outFields=EVENT_NAME,EVENT_TYPE,ORDER_ALERT_STATUS,ISSUING_AGENCY,MULTI_SOURCED_POPULATION,MULTI_SOURCED_HOMES,DATE_MODIFIED&returnGeometry=false&returnCentroid=true&outSR=4326&f=json",
  );
  if (d.error) throw new Error("the map service returned an error");
  const by = new Map();
  for (const { attributes: a, centroid: c } of d.features || [])
    if (a.ORDER_ALERT_STATUS === "Order" && c && Date.now() - a.DATE_MODIFIED < 30 * DAY) {
      const e = by.get(a.EVENT_NAME) || by.set(a.EVENT_NAME, { ...a, c, people: 0, homes: 0 }).get(a.EVENT_NAME);
      e.people += a.MULTI_SOURCED_POPULATION || 0;
      e.homes += a.MULTI_SOURCED_HOMES || 0;
      e.DATE_MODIFIED = Math.max(e.DATE_MODIFIED, a.DATE_MODIFIED);
    }
  return [...by.values()].map(e => ({
    id: "bc:" + e.EVENT_NAME,
    src: "Emergency Info BC",
    cat: /fire/i.test(e.EVENT_TYPE) ? "fire" : /flood|slide|debris/i.test(e.EVENT_TYPE) ? "flood" : "incident",
    sev: e.people >= 5000 || e.homes >= 2000 ? 3 : e.people >= 250 || e.homes >= 100 ? 2 : 1,
    title: "Evacuation order: " + e.EVENT_NAME,
    place: `${e.ISSUING_AGENCY}, British Columbia`,
    lon: e.c.x,
    lat: e.c.y,
    cc: "CA",
    time: e.DATE_MODIFIED,
    ongoing: true,
    url: "https://www.emergencyinfobc.gov.bc.ca/",
    facts: [
      ["Homes", e.homes.toLocaleString("en")],
      ["People", e.people.toLocaleString("en")],
    ],
  }));
}

/** Federal disaster declarations for one state in the past four months, one line per disaster. */
export async function fema(code) {
  if (!/^[A-Z]{2}$/.test(code)) return [];
  const from = new Date(Date.now() - 120 * DAY).toISOString().slice(0, 10);
  const q = `$orderby=declarationDate desc&$top=1000&$filter=state eq '${code}' and declarationDate ge '${from}'&$select=femaDeclarationString,disasterNumber,declarationType,declarationDate,incidentType,declarationTitle,incidentBeginDate,incidentEndDate,designatedArea`;
  return group(
    (await getJSON("https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?" + encodeURI(q)))
      .DisasterDeclarationsSummaries || [],
  );
}
const TYPE = { DR: "Major disaster", EM: "Emergency", FM: "Fire management help" };
export function group(rows) {
  const by = new Map();
  for (const r of rows) {
    const o =
      by.get(r.femaDeclarationString) || by.set(r.femaDeclarationString, { ...r, n: 0 }).get(r.femaDeclarationString);
    o.n++;
  }
  return [...by.values()].map(r => ({
    id: r.femaDeclarationString,
    type: TYPE[r.declarationType] || "Declaration",
    title: r.declarationTitle
      .toLowerCase()
      .replace(/^./, c => c.toUpperCase())
      .replace(
        /\b(hurricane|tropical storm|typhoon) (\w)/gi,
        (_, a, b) => a[0].toUpperCase() + a.slice(1) + " " + b.toUpperCase(),
      ),
    declared: Date.parse(r.declarationDate),
    from: Date.parse(r.incidentBeginDate),
    to: r.incidentEndDate ? Date.parse(r.incidentEndDate) : null,
    areas: r.n,
    url: "https://www.fema.gov/disaster/" + +r.disasterNumber,
  }));
}
