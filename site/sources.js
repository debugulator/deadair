// Every live feed. Each one returns plain objects; nothing here touches the page.
import { OUTLETS, CHATTER } from "./config.js";
import { findPlace, ccAt, km, countryByName, regionPoint, ctry } from "./geo.js";

export async function getJSON(url, ms = 25000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error("answered with error " + r.status);
    return await r.json();
  } catch (e) { throw new Error(e.name === "AbortError" ? "took too long to answer" : e.name === "TypeError" ? "couldn't be reached" : e.message); }
  finally { clearTimeout(t); }
}
const utc = s => { const v = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + "Z"); return Number.isFinite(v) ? v : Date.now(); };
const cut = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;

/* ---------- Disasters ---------- */

async function usgs() {
  const [day, week] = await Promise.all(["2.5_day", "4.5_week"].map(f => getJSON(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${f}.geojson`)));
  const seen = new Set(), out = [];
  for (const f of [...day.features, ...week.features]) {
    if (seen.has(f.id) || f.properties.type !== "earthquake" || f.properties.mag < 3.5 && !(f.properties.felt >= 25)) continue; seen.add(f.id);
    const p = f.properties, [lon, lat, depth] = f.geometry.coordinates, m = p.mag;
    const sev = p.alert === "red" || p.alert === "orange" || m >= 7 ? 3 : p.alert === "yellow" || m >= 5.8 ? 2 : 1;
    out.push({ id: "usgs:" + f.id, src: "USGS", cat: "quake", sev, mag: m, title: `Magnitude ${m.toFixed(1)} earthquake`, place: p.place || "", lon, lat, time: p.time, url: p.url,
      facts: [["Depth", Math.round(depth) + " km"], p.felt && ["Felt reports", p.felt.toLocaleString()], p.tsunami && ["Tsunami", "Check official tsunami centres"], p.alert && ["USGS impact alert", p.alert]].filter(Boolean) });
  }
  return out;
}

const GD = { EQ: "quake", TC: "storm", FL: "flood", VO: "volcano", WF: "fire", DR: "drought" };
async function gdacs() {
  const d = await getJSON("https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP");
  return d.features.filter(f => f.geometry?.type === "Point" && GD[f.properties.eventtype]).map(f => {
    const p = f.properties, [lon, lat] = f.geometry.coordinates, cat = GD[p.eventtype];
    const started = utc(p.fromdate), last = Math.min(Date.now(), Math.max(utc(p.todate), started));
    return { id: `gdacs:${p.eventtype}${p.eventid}`, src: "GDACS", cat, sev: { Orange: 2, Red: 3 }[p.alertlevel] || 1, mag: cat === "quake" ? p.severitydata?.severity : undefined,
      title: p.name || p.description, place: p.country || "", lon, lat, began: started, time: cat === "quake" ? started : last, ongoing: cat !== "quake" && p.iscurrent === "true", url: `https://www.gdacs.org/report.aspx?eventtype=${p.eventtype}&eventid=${p.eventid}`,
      facts: [["GDACS alert", p.alertlevel], p.severitydata?.severitytext && ["Size", p.severitydata.severitytext], cat !== "quake" && ["Started", new Date(started).toUTCString().slice(5, 16)]].filter(Boolean) };
  });
}

const EO = { wildfires: "fire", severeStorms: "storm", volcanoes: "volcano", floods: "flood" };
async function eonet() {
  const d = await getJSON("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&category=wildfires,severeStorms,volcanoes,floods");
  // The wildfire list includes planned burns. Those aren't emergencies.
  return d.events.filter(e => !/^prescribed fire/i.test(e.title) && EO[e.categories[0]?.id]).flatMap(e => {
    const g = e.geometry.at(-1); if (g?.type !== "Point") return [];
    const [lon, lat] = g.coordinates, cat = EO[e.categories[0].id], v = g.magnitudeValue;
    return [{ id: "eonet:" + e.id, src: "NASA EONET", cat, sev: cat === "storm" && v >= 96 ? 3 : cat === "storm" && v >= 64 || cat === "fire" && v >= 50000 ? 2 : 1, title: e.title.replace(/^Wildfire (.+?),.*/, "$1 wildfire"), place: e.title.split(",").slice(1).join(",").trim(), lon, lat, time: utc(g.date), url: e.sources?.[0]?.url || e.link,
      track: cat === "storm" ? e.geometry.map(x => x.coordinates) : null, facts: v ? [[cat === "storm" ? "Wind" : "Size", v.toLocaleString() + " " + g.magnitudeUnit]] : [] }];
  });
}

function middle(g) {
  const pts = (g.type === "Polygon" ? g.coordinates[0] : g.coordinates.flatMap(p => p[0]));
  return pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
}
async function nws() {
  const base = "https://api.weather.gov/alerts/active?status=actual&";
  const sets = await Promise.all(["severity=Extreme", "event=" + encodeURIComponent("Tsunami Warning,Tsunami Watch,Tsunami Advisory")].map(q => getJSON(base + q)));
  const seen = new Set();
  return sets.flatMap(s => s.features).flatMap(f => {
    const p = f.properties; if (seen.has(p.id)) return []; seen.add(p.id);
    let at = f.geometry ? middle(f.geometry) : null;
    if (!at) { const st = (p.geocode?.UGC?.[0] || "").slice(0, 2), r = regionPoint("US", "#" + st); if (r) at = [r.lon, r.lat]; }
    if (!at) return [];
    return [{ id: "nws:" + p.id, src: "US National Weather Service", cat: "weather", sev: /tornado warning|tsunami warning|flash flood warning/i.test(p.event) ? 3 : 2, title: p.event, place: cut(p.areaDesc || "", 90), lon: at[0], lat: at[1], cc: "US", time: utc(p.sent), url: "https://www.weather.gov/alerts",
      facts: [["Ends", p.ends || p.expires ? new Date(p.ends || p.expires).toUTCString().slice(5, 22) + " UTC" : "Not given"]], note: cut(p.headline || "", 200) }];
  });
}

async function who() {
  const d = await getJSON("https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=25&$select=Title,OverrideTitle,PublicationDate,UrlName");
  return d.value.flatMap(v => {
    const title = (v.OverrideTitle || v.Title).trim(), where = title.split(/\s*[-–—,]\s*/).slice(1).reverse().map(countryByName).find(Boolean) || findPlace(title);
    return where ? [{ id: "who:" + v.UrlName, src: "WHO", cat: "health", sev: /ebola|marburg|h5n1|plague/i.test(title) ? 2 : 1, title, place: where.name, lon: where.lon, lat: where.lat, cc: where.cc, rough: true, time: utc(v.PublicationDate), url: "https://www.who.int/emergencies/disease-outbreak-news/item/" + encodeURIComponent(v.UrlName), facts: [] }] : [];
  });
}

/* ---------- Conflict, from Wikipedia ---------- */

const wiki = page => getJSON(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&redirects=1&origin=*`)
  .then(d => { if (!d.parse) throw new Error("page missing"); return new DOMParser().parseFromString(d.parse.text, "text/html"); });
const MONTHS = "January February March April May June July August September October November December".split(" ");

export function parseCurrentEvents(doc, day) {
  const out = []; let section = "";
  for (const el of doc.querySelector(".current-events-content")?.children || []) {
    if (el.tagName === "P") { section = el.textContent.trim(); continue; }
    const kind = /armed conflict/i.test(section) ? "conflict" : /disaster|accident/i.test(section) ? "incident" : null;
    if (!kind || el.tagName !== "UL") continue;
    for (const li of el.querySelectorAll("li")) {
      if (li.querySelector("ul")) continue;
      const links = [...li.querySelectorAll('a[href^="http"]')], url = links[0]?.getAttribute("href");
      const outlet = links.map(a => a.textContent.replace(/[()]/g, "").trim()).join(", ");
      links.forEach(a => a.remove());
      const text = li.textContent.replace(/\s+/g, " ").trim(), topics = [];
      for (let p = li.parentElement?.closest("li"); p; p = p.parentElement?.closest("li")) topics.push(p.querySelector("a")?.textContent || "");
      if (text) out.push({ text, url, outlet, topic: topics[0] || "", topics, kind, time: Math.min(Date.now(), day + 432e5), dayOnly: true, via: "Wikipedia" });
    }
  }
  return out;
}
async function currentEvents() {
  const now = new Date(), days = [0, 1, 2, 3, 4, 5, 6].map(n => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n));
  const got = await Promise.allSettled(days.map(async t => { const d = new Date(t); return parseCurrentEvents(await wiki(`Portal:Current_events/${d.getUTCFullYear()}_${MONTHS[d.getUTCMonth()]}_${d.getUTCDate()}`), t); }));
  if (got.every(g => g.status === "rejected")) throw got[0].reason;
  return got.flatMap(g => g.value || []).map(report).filter(Boolean);
}

/** Active wars: {country code: {tier, names}}. Only each conflict's main country is used, because the lists also name every country it has spilled into. */
export async function wars() {
  const doc = await wiki("List_of_ongoing_armed_conflicts"), out = {};
  doc.querySelectorAll("style,sup").forEach(x => x.remove());
  [...doc.querySelectorAll("table.wikitable")].slice(0, 2).forEach((t, i) => [...t.rows].slice(1).forEach(row => {
    if (row.cells.length < 4) return;
    const name = row.cells[1].querySelector("a")?.textContent || "", list = [...row.cells[3].querySelectorAll("a")].map(a => a.textContent).filter(Boolean);
    const main = [list[0]]; if (/arab.israeli/i.test(name)) main.push("Palestine"); if (/russo/i.test(name)) main.push("Russia"); if (/sahel/i.test(name)) main.splice(0, 1, "Mali", "Burkina Faso", "Niger");   // listed alphabetically there
    for (const n of main) { const c = n && countryByName(n); if (!c) continue; const o = out[c.cc] ??= { tier: i + 1, names: [] }; o.tier = Math.min(o.tier, i + 1); if (name && name !== "Aftermath") o.names.push(name); }
  }));
  if (!Object.keys(out).length) throw new Error("page layout changed");
  return out;
}

/* ---------- Headlines ---------- */

const RE = {
  outage: /\b(internet (outage|blackout|shutdown|disruption)|network (outage|disruption)|connectivity|power (outage|cut)s?|blackout|undersea cable|submarine cable|cable cut|cyberattack|cyber attack)\b/i,
  disaster: /\b(earthquakes?|quake|tsunami|floods?|flooding|wildfires?|bushfires?|hurricane|typhoon|cyclone|landslides?|mudslide|avalanche|eruption|erupts|volcano|tornado(es)?|blizzard|heat ?wave|drought|famine|storm)\b/i,
  conflict: /\b(air ?strikes?|air raid|missiles?|rocket (fire|attack)s?|drone (attack|strike)s?|drones|shelling|shelled|bomb(s|ed|ing|ings)?|bombardment|invasion|invades?|troops|offensive|cease-?fire|militants?|insurgents?|rebels|gunmen|warplanes?|war crimes?|martial law|coup|military (strike|attack|operation|action|base)s?|frontline|front line|(attack|strike|strikes|attacks) (on|against|in|near)|terror(ist)? attack|hostages?|blockade)\b/i,
  incident: /\b(explosions?|blast|derail(s|ed|ment)?|(plane|helicopter|jet|train|bus|ferry) (crash|crashes|sinks|collision)|crash(es|ed)? .*(kill|dead)|mass shooting|(building|bridge|roof|dam|mine|tower) collapses?|stampede|crowd crush|evacuat(e|ed|es|ion|ions)|chemical (leak|spill)|capsiz(es|ed)|state of emergency|death toll)\b/i,
};
const NOT = /\b(box office|album|season|playoffs?|quarterback|premier league|nba|nfl|recipe|review|opinion|podcast|quiz|stocks?|shares|heart attack|hunger strike|union|walkout|workers strike|ai chatbot|movie|film)\b/i;
const HIT = /\b(strikes?|struck|attacks?|bombs?|shells|raids?|invades?)\s+(?!Out\b|Gold\b|Deal\b)\p{Lu}|\bfighting (in|near|around)\b|\b(civilians?|soldiers?|police officers?) (are |were )?(killed|wounded)\b/u;
export const classify = s => NOT.test(s) ? null : Object.keys(RE).find(k => RE[k].test(s)) || (HIT.test(s) ? "conflict" : null);

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozens: 24, scores: 40, hundreds: 200 };
export function deaths(s) {
  let max = 0; const n = "(\\d[\\d,]*|" + Object.keys(WORDS).join("|") + ")";
  for (const re of [new RegExp(n + "(?:\\s+(?!and\\b)[\\w-]+){0,3}\\s+(?:are |were |been |is |was |confirmed )*(?:killed|dead|die|dies|died|deaths)\\b", "gi"), new RegExp("\\b(?:kill(?:s|ed|ing)?|death toll (?:rises|climbs|hits|reaches)(?: to)?)\\s+(?:at least |more than |over |about |nearly |up to )?" + n + "\\b", "gi")])
    for (const m of s.matchAll(re)) { const v = WORDS[m[1].toLowerCase()] || +m[1].replace(/,/g, ""); if (v < 3000 && !(v >= 1990 && v <= 2030)) max = Math.max(max, v); }
  return max;
}

// Reaction and analysis: about an emergency, but not news of one.
const TALK = /\b(explain(s|ed|er)?|analy[sz](es|ed|is)|why|how|what to know|briefing|opinion|critici[sz]\w*|condemn\w*|protest\w*|react\w*|hail(s|ed)?|celebrat\w*|defend(s|ed)|summon(s|ed)|polls?|survey|support for|senators?|senate|congress\w*|democrats?|democratic leader|republicans?|lawmakers|dollar|markets?|experts?|dissident|correspondent|foreign minister|diplomat\w*|remain calm|suggest(s|ed)|hints?|legality|speaks|discuss\w*)\b/i;

/** Turn a headline into a report: what kind of thing, where, and how bad. */
export function report(h) {
  const kind = h.kind || classify(h.text); if (!kind) return { ...h, kind: null };
  // A strike by a country isn't a strike on it, so nationalities don't count, and the US comes last.
  const war = kind === "conflict", talk = !!h.live && TALK.test(h.text);
  let place = war ? findPlace(h.text, { avoid: "US", strict: true }) || (/\b(in|at|near)\s+\p{Lu}/u.test(h.text) && !findPlace(h.text, { avoid: "US" }) ? findPlace(h.text, { strict: true }) : null) : findPlace(h.text);
  if (!place || place.rough) for (const t of h.topics || []) { const p = findPlace(t); if (p && (!place || !p.rough && p.cc === place.cc)) { place = p; break; } }
  return { ...h, kind, talk, place, deaths: deaths(h.text) };
}
const CATOF = { conflict: "conflict", incident: "incident", disaster: null, outage: null };
export function disasterCat(s) {
  return /quake|tsunami/i.test(s) ? "quake" : /flood|landslide|mudslide/i.test(s) ? "flood" : /fire/i.test(s) ? "fire" : /hurricane|typhoon|cyclone|storm/i.test(s) ? "storm" : /erupt|volcano/i.test(s) ? "volcano" : /drought|famine/i.test(s) ? "drought" : "incident";
}

/** Group located reports into one map marker per place and kind. */
export function groupReports(reports) {
  const g = new Map();
  for (const r of reports) {
    if (!r.place || r.talk || r.kind === "outage" || !r.kind) continue;
    const cat = CATOF[r.kind] || disasterCat(r.text), k = [r.place.lon, r.place.lat, cat].join();
    (g.get(k) || g.set(k, { cat, place: r.place, items: [] }).get(k)).items.push(r);
  }
  return [...g].map(([k, { cat, place, items }]) => {
    items.sort((a, b) => b.time - a.time);
    const told = new Set(); items = items.filter(i => !told.has(i.text) && told.add(i.text));
    const top = Math.max(...items.map(i => i.deaths || 0)), days = new Set(items.map(i => i.outlet || i.via)).size;
    return { id: "rep:" + k, src: "News reports", cat, sev: top >= 40 ? 3 : top >= 10 || days >= 4 ? 2 : 1, title: cut(items[0].text, 110).replace(/\.$/, ""), place: place.name, lon: place.lon, lat: place.lat, cc: place.cc, rough: place.rough, time: items[0].time, dayOnly: items[0].dayOnly, items, count: items.length, facts: [] };
  });
}

/* ---------- Bluesky ---------- */

const BSKY = "https://public.api.bsky.app/xrpc/", link = (did, rkey) => `https://bsky.app/profile/${did}/post/${rkey}`;
function headline(rec, outlet, url, time) {
  if (rec.langs?.length && !rec.langs.some(l => l.startsWith("en"))) return null;
  const ext = rec.embed?.external; let text = (rec.text || "").replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "").replace(/https?:\/\/\S+|\b[\w-]+(\.[\w-]+)+\/\S*/g, "").replace(/\s*(Follow live updates|Read more( updates)?|Read more here|More here|Watch|Details):?\s*$/i, "").replace(/\s+/g, " ").trim();
  if (ext?.title && (text.length < 25 || !text)) text = ext.title;
  return text ? report({ text: cut(text, 280), url: /^https?:/.test(ext?.uri || "") ? ext.uri : url, outlet, time, live: true }) : null;
}
/** Loads recent headlines, then keeps a live connection open. */
export async function headlines(onItems, onState) {
  const handles = Object.keys(OUTLETS), names = {};
  const prof = await getJSON(BSKY + "app.bsky.actor.getProfiles?" + handles.map(h => "actors=" + h).join("&"));
  prof.profiles.forEach(p => names[p.did] = OUTLETS[p.handle] || p.displayName);
  const past = await Promise.allSettled(prof.profiles.map(async p => (await getJSON(`${BSKY}app.bsky.feed.getAuthorFeed?actor=${p.did}&limit=40&filter=posts_no_replies`)).feed
    .filter(f => !f.reason).map(f => headline(f.post.record, names[p.did], link(p.did, f.post.uri.split("/").pop()), Math.min(Date.now(), utc(f.post.indexedAt))))));
  onItems(past.flatMap(x => x.value || []).filter(Boolean).filter(x => x.time > Date.now() - 7 * 864e5), false);
  let wait = 1000, cursor = 0, host = 0;
  const open = () => {
    const ws = new WebSocket(`wss://jetstream${1 + host % 2}.us-west.bsky.network/subscribe?wantedCollections=app.bsky.feed.post&${Object.keys(names).map(d => "wantedDids=" + d).join("&")}${cursor ? "&cursor=" + cursor : ""}`);
    ws.onopen = () => { wait = 1000; onState(true); };
    ws.onmessage = m => {
      const d = JSON.parse(m.data); cursor = d.time_us; const c = d.commit;
      if (d.kind !== "commit" || c.operation !== "create" || c.record?.reply) return;
      const h = headline(c.record, names[d.did], link(d.did, c.rkey), Math.floor(d.time_us / 1000)); if (h) onItems([h], true);
    };
    ws.onclose = () => { onState(false); host++; setTimeout(open, wait); wait = Math.min(wait * 2, 60000); };
  };
  open();
}
export async function searchPosts(q, limit = 12) {
  const d = await getJSON(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&sort=latest&limit=${limit}`);
  return d.posts.map(p => ({ text: cut((p.record.text || "").replace(/\s+/g, " "), 260), who: p.author.displayName || p.author.handle, time: utc(p.indexedAt), url: link(p.author.did, p.uri.split("/").pop()) }));
}
/** Posts per minute for each tracked word, from how quickly the latest 40 arrived. */
export async function chatter() {
  const out = {};
  for (const term of CHATTER) {
    const p = await searchPosts(term.includes(" ") ? `"${term}"` : term, 40); if (p.length < 5) { out[term] = 0; continue; }
    out[term] = p.length / Math.max(.05, (Date.now() - Math.min(...p.map(x => x.time))) / 6e4);
  }
  return out;
}

/* ---------- Prediction markets, from Polymarket ---------- */
const WORSE = /\b(invade|invasion|military action|strikes?|clash|war\b|blockades|airspace closed|effectively closed|regime falls?|captures?|mobiliz\w+|downs|attacks?|coup|martial law|detonat\w+|nuclear (test|weapon)|earthquakes?|pandemic|hurricane|landfall|ebola|public health emergency)\b/i;
const BETTER = /\b(cease-?fire|truce|peace|deal|diplomatic meeting|prisoner exchange|end of .*blockade|reopens?)\b/i;
const CHAFF = /\b(winner|election|nominee|custody|out as|out before|out by|leader (end|change)|leadership change|return to|how many different|secretary|president of|all time high|temperature|abraham accords)\b/i;
/** One market per question: the most traded date or option that is still open, leaning towards ones with time left to run. */
export function pickMarkets(events, now = Date.now()) {
  const out = [];
  for (const e of events) {
    if (CHAFF.test(e.title)) continue;
    const better = BETTER.test(e.title), worse = !better && WORSE.test(e.title); if (!better && !worse) continue;
    const open = (e.markets || []).flatMap(m => {
      try { const o = JSON.parse(m.outcomes), p = +JSON.parse(m.outcomePrices)[0], end = Date.parse(m.endDate || e.endDate); return o[0] === "Yes" && !m.closed && m.active && end > now && p > .002 && p < .998 ? [{ m, p, end }] : []; } catch { return []; }
    }).map(o => ({ ...o, w: ((o.m.volume24hr || 0) + 1) * (o.end - now > 10 * 864e5 ? 5 : 1) })).sort((a, b) => b.w - a.w);   // a date that's days away says little
    if (!open.length) continue;
    const { m, p, end } = open[0], title = (m.question || e.title).replace(/\s+/g, " ").trim(), war = !/earthquake|pandemic|hurricane|landfall|ebola|health/i.test(e.title);
    let ccs = [];
    if (war && !/\b(EU|NATO) (country|member)/.test(title)) {
      const pair = title.match(/^(?:Will )?(\p{Lu}[\p{L}.]+) x (\p{Lu}[\p{L}]+)/u), one = findPlace(title, { avoid: "US", strict: true }) || findPlace(title, { avoid: "US" });
      ccs = pair ? [pair[1], pair[2]].map(n => countryByName(n)?.cc).filter(c => c && c !== "US") : one ? [one.cc] : [];
    }
    const topic = ccs.length ? [...ccs].sort().join() + (e.title.match(better ? BETTER : WORSE)?.[0] || "").toLowerCase() : e.id;
    out.push({ topic, weight: (+e.volume24hr || 0) * (end - now > 10 * 864e5 ? 5 : 1), id: "pm:" + e.id, title, p, day: +m.oneDayPriceChange || 0, week: +m.oneWeekPriceChange || 0, vol: +e.volume24hr || 0, end, dir: worse ? 1 : -1, holds: /continues|holds/i.test(e.title), ccs: war ? ccs : [], url: "https://polymarket.com/event/" + encodeURIComponent(e.slug), options: open.length });
  }
  // The same question often runs as several markets with different end dates. Keep one.
  const best = new Map(); for (const m of out) if (!best.has(m.topic) || best.get(m.topic).weight < m.weight) best.set(m.topic, m);
  return [...best.values()].filter(m => m.vol >= (m.ccs.length ? 5000 : 1000)).sort((a, b) => b.vol - a.vol).slice(0, 40);
}
export async function markets() {
  const get = (tag, n) => getJSON(`https://gamma-api.polymarket.com/events?closed=false&active=true&tag_slug=${tag}&order=volume24hr&ascending=false&limit=${n}`);
  const sets = await Promise.allSettled([get("geopolitics", 45), get("earthquakes", 4), get("pandemics", 6), get("hurricanes", 3)]);
  if (sets[0].status === "rejected") throw sets[0].reason;
  const seen = new Set(); return pickMarkets(sets.flatMap(s => s.value || []).filter(e => !seen.has(e.id) && seen.add(e.id)));
}

/* ---------- Pentagon pizza chatter ---------- */
/** The sites that tracked pizza shops near the Pentagon are gone, so this counts posts about it instead. */
export function pizzaCount(recent, older, now = Date.now()) {
  const on = p => /pizza/i.test(p.record.text) && /pentagon|index|tracker/i.test(p.record.text), age = p => (now - Date.parse(p.indexedAt)) / 864e5;
  const perDay = Array(14).fill(0); recent.filter(on).forEach(p => { const d = Math.floor(age(p)); if (d >= 0 && d < 14) perDay[13 - d]++; });
  const old = older.filter(on), span = old.length ? Math.max(...old.map(age)) - 14 : 0, usual = Math.max(.5, span > 0 ? old.length / span : 0), today = perDay[13];
  return { perDay, today, usual, ratio: today / usual, level: today < 3 || today / usual < 3 ? 0 : today / usual < 10 ? 1 : 2 };
}
export async function pizza() {
  const get = x => getJSON("https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=pentagon%20pizza&sort=latest&limit=100" + x).then(d => d.posts || []), edge = encodeURIComponent(new Date(Date.now() - 14 * 864e5).toISOString());
  const recent = await get("&since=" + edge), older = await get("&until=" + edge); return pizzaCount(recent, older);
}

export async function spaceWeather() { const d = (await getJSON("https://services.swpc.noaa.gov/products/noaa-scales.json"))["0"]; return { radio: +d.R.Scale || 0, radiation: +d.S.Scale || 0, geomagnetic: +d.G.Scale || 0 }; }
export async function radar() { const d = await getJSON("https://api.rainviewer.com/public/weather-maps.json"), f = d.radar.past.at(-1); return f ? `${d.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png` : null; }

export const EVENT_FEEDS = [
  { id: "usgs", name: "USGS earthquakes", every: 60, run: usgs }, { id: "gdacs", name: "GDACS disaster alerts", every: 300, run: gdacs },
  { id: "eonet", name: "NASA natural events", every: 1800, run: eonet }, { id: "nws", name: "US weather alerts", every: 120, run: nws },
  { id: "who", name: "WHO outbreak news", every: 21600, run: who }, { id: "wiki", name: "Wikipedia current events", every: 600, run: currentEvents, reports: true },
];

/** Merge feeds, dropping the same event reported by a second agency. Earlier feeds win. */
export function mergeEvents(lists) {
  const out = [];
  for (const e of lists.flat()) {
    const [d, t] = { quake: [120, 3e5], storm: [400, 3 * 864e5], volcano: [30, 60 * 864e5], fire: [15, 10 * 864e5], flood: [40, 10 * 864e5] }[e.cat] || [0, 0];
    const twin = d && !e.items && out.find(o => o.cat === e.cat && !o.items && o.src !== e.src && Math.abs(o.time - e.time) < t && km(o, e) < d);
    if (twin) { twin.sev = Math.max(twin.sev, e.sev); twin.track ||= e.track; twin.also = [...(twin.also || []), [e.src, e.url]]; continue; }
    if (e.cc === undefined) e.cc = ccAt(e.lon, e.lat);
    // Headlines about a disaster an agency already lists belong with that entry.
    const same = e.items && e.cat !== "conflict" && e.cat !== "incident" && out.filter(o => o.cat === e.cat && !o.items && Math.abs(o.time - e.time) < 2 * 864e5 && (o.cc === e.cc || km(o, e) < 600)).sort((a, b) => b.sev - a.sev || (b.mag || 0) - (a.mag || 0))[0];
    if (same) { same.news = [...(same.news || []), ...e.items]; continue; }
    out.push({ ...e });
  }
  return out;
}
export { ctry };
