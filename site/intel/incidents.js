// Turns reports into distinct events, and keeps two questions apart: how bad was it, and how sure are we?
// How bad comes from the type of event, deaths and how far it spread. More reports of the same event only make us surer that it happened.
import { HOUR as H } from "../core/time.js";
import { km, norm } from "../core/geo.js";
import { cut, disasterCat, countsAsEvent } from "../core/text.js";
import { plain, deedAt } from "../core/happened.js";
import { link, claimed } from "./relations.js";
import { wording } from "./naming.js";
import { RULES, deathPoints } from "./rules.js";

const SEIZE =
  /\b(coup|junta (?:seizes|takes)|seiz\w+ power|ground (?:offensive|invasion|assault)|invades?|invaded|launch\w* (?:an? )?(?:\w+ )?(?:invasion|offensive))\b/i;
const STRIKE =
  /\b(air ?strikes?|air raids?|missiles?|rockets?|drones?|shell(?:ing|ed|s)|bomb\w*|warplanes?|artillery|struck|strikes?)\b/i;
const ARMED =
  /\b(gunm[ae]n|shoot\w*|shot|raid\w*|clash\w*|fighting|ambush\w*|abduct\w*|kidnap\w*|hostages?|attack\w*|kill\w*|stabb\w*|militants?|insurgents?|rebels)\b/i;
const CALM =
  /\b(intercept\w*|shoots? down|shot down|downs|downed|airspace|violat\w+|strayed|unintentional|malfunction|cease-?fire|truce|prisoners?|talks|buys?|radar|exercises?|deploy\w*|warn\w*|threat(?:en\w*|s)?|vows?|plans?|rules out|calls?|called)\b/i;
const MAJOR =
  /\b(explosions?|explod\w+|blast|collaps\w+|chemical|capsiz\w+|sinks?|sank|derail\w*|stampede|crowd crush|(?:plane|jet|helicopter|airliner|aircraft|embraer|boeing|airbus|cessna)\b.{0,40}\bcrash\w*|crash\w*\b.{0,40}\b(?:plane|jet|helicopter|airliner|aircraft|embraer|boeing|airbus|cessna))\b/i;
const WIDE =
  /\b(nationwide|across the country|countrywide|(?:several|multiple|dozens of|many|\w+teen|[4-9]|\d\d+) (?:\w+ )?(?:cities|towns|regions|provinces|states|villages|districts|oblasts))\b/i;
// A new attack on a place already hit, as opposed to talk of one. And news that only exists because of an earlier attack.
const FRESH =
  /\b(?:another|fresh|second|third|new|more)\s+(?:\w+\s+){0,2}(?:strikes?|attacks?|air ?strikes?|raids?|wave|barrage|shelling)\b|\bovernight\b/i;
// "The death toll rises to 50" is the same disaster as yesterday's, not another one.
const UPDATE = /\b(death toll|more bodies|(?:rises|rose|increases|increased|climbs|climbed) to \d)/i;
const MAYBE = /\b(warn\w*|threat\w*|would|could|may|might|plans?|vows?|fears?|if|possible)\b/i;
const AFTER =
  /\b(after|following|in (?:the )?(?:wake|response|aftermath)|amid|over|since)\b[^.]{0,60}\b(strikes?|attacks?|bombings?|air ?strikes?|raids?|invasion|military action)\b/i;
/** News that only exists because of an earlier attack, unless something new was done first: "Russia bombs Kyiv after an attack on Moscow". */
function aftermath(t) {
  const since = t.search(AFTER);
  return since >= 0 && !(deedAt(t) >= 0 && deedAt(t) < since);
}
const FAMILY = { foreign: 2, strike: 2, seize: 2, armed: 1, tension: 0 }; // kinds of fighting that vague reports mix up

const MADE =
  /\b(state of emergency|explosions?|explod\w+|blast|collaps\w+|crash\w*|derail\w*|capsiz\w+|collid\w*|shipwreck|(?:boat|ferry|vessel|ship)\b.{0,40}\b(?:sinks?|sank|sunk))\b/i;
/** Which kind of trouble a report belongs with. Wikipedia files floods and avalanches under accidents, while headlines about the same ones are natural disasters. */
function family(r) {
  if (r.kind === "conflict") return "conflict";
  const cat = disasterCat(r.text);
  return r.kind === "incident" && (cat === "fire" || MADE.test(r.text)) ? "incident" : cat;
}
/** What kind of event one report describes, as a key of RULES.kinds. */
function kindOf(r, cat = family(r)) {
  let k = known.get(r);
  if (!k) known.set(r, (k = work(r, cat)));
  return k;
}
const known = new WeakMap(); // reading a sentence is slow, and each one is asked about many times
function work(r, cat) {
  // Petrol bombs and crude bombs are thrown in street fights. "Hours before the ceasefire" doesn't make an attack less of one.
  const t = plain(r.text)
    .replace(/\b(?:petrol|crude|gasoline|fire) ?bombs?\b/gi, "firebomb")
    .replace(/\b(?:before|after|despite|amid|during) [^.,;]{0,40}(?:cease-?fire|truce)\b/gi, "");
  if (/\bbomb threat\b/i.test(t) && !r.deaths) return "tension";
  const hurt = /\b(?:injur|wound)\w*\b/i.test(t);
  // "Explosions rock Kyiv hours after Zelensky warned of strikes" isn't calm. The word has to come before anything that was done.
  const calm = t.search(CALM);
  const quiet = calm >= 0 && !r.deaths && !hurt && !(deedAt(t) >= 0 && deedAt(t) < calm);
  if (cat === "incident")
    return /\b(shooting|gunm[ae]n|shot dead)\b/i.test(t)
      ? "armed"
      : MAJOR.test(t)
        ? "blast"
        : /\bstate of emergency\b/i.test(t)
          ? "emergency"
          : "crash";
  if (cat !== "conflict") return "natural";
  if (aftermath(t) && !r.deaths) return "tension";
  const l = link(t, r.place);
  if (l?.type === "attack" && l.from.startsWith("c:") && l.to === "c:" + r.place?.cc && !quiet) return "foreign";
  return SEIZE.test(t) ? "seize" : STRIKE.test(t) && !quiet ? "strike" : ARMED.test(t) && !quiet ? "armed" : "tension";
}
const outletsOf = r => [
  ...String(r.outlet || "")
    .split(", ")
    .filter(Boolean),
  ...(r.via ? [r.via] : []),
];

/** Everyone who reported something, without repeats. Wikipedia counts as one more. */
export const supporters = items => [...new Set(items.flatMap(outletsOf))];

const loose = r => r.kind === "conflict" && !r.deaths && aftermath(plain(r.text));
const update = r => r.deaths > 0 && UPDATE.test(r.text);
const NATURE = new Set(["quake", "flood", "storm", "volcano", "drought", "heat"]);
const GROWS = 48; // hours in which the toll of one event can still climb steeply
/** How well a report's death toll fits an event. Tolls climb as bodies are found, so a higher one later on is fine, but a much lower one later on means another event. */
function tolls(report, event) {
  if (!report.deaths || !event.deaths) return 0;
  if (report.deaths === event.deaths) return 3;
  if (Math.max(report.deaths, event.deaths) / Math.min(report.deaths, event.deaths) <= 1.6) return 1;
  // Reports aren't read in the order they were written, so go by their own times.
  // When only one of the two says where, a different toll is the only sign that they aren't the same thing.
  const climbed =
    report.time >= event.tollAt === report.deaths > event.deaths && !report.place.rough === !event.place.rough;
  if (climbed && Math.abs(report.time - event.tollAt) <= GROWS * H) return 0;
  return NATURE.has(event.cat) ? -1 : -4; // two floods in one place in three days are rare, and slower newsrooms repeat early tolls
}
const PLAIN = /^(?:the|and|of|region|oblast|province|state|district|north|south|east|west|new|city)$/;
const parts = name =>
  norm(name.split(",")[0])
    .split(" ")
    .filter(w => w.length > 3 && !PLAIN.test(w));
/** Two newsrooms can name one place differently: "Kashmir" and "Jammu and Kashmir", or a town and the region around it. */
function samePlace(report, event) {
  const [a, b] = [parts(report.place.name), parts(event.place.name)];
  const told = (words, items) => items.some(r => words.length && words.every(w => norm(r.text).split(" ").includes(w)));
  return a.some(w => b.includes(w)) || told(b, [report]) || told(a, event.items);
}
/** The same unusual number of deaths, given within a day. Small numbers turn up too often to mean anything. */
const sameToll = (report, event) =>
  Math.min(report.deaths || 0, event.deaths) >= 20 &&
  Math.max(report.deaths, event.deaths) / Math.min(report.deaths, event.deaths) <= 1.1 &&
  Math.abs(report.time - event.tollAt) <= 24 * H;
/** How well a report of this kind fits an event already found, higher being better, or 0 when it can't be the same one. */
function fit(r, kind, i) {
  const gap = (r.time - i.first) / H;
  const near = !r.place.rough && !i.place.rough;
  const away = near ? km(r.place, i.place) : 0;
  // Further apart than one city, only real evidence joins two reports. Strikes on two cities on one night are two events.
  if (away > 60 && !(away < 300 && kind === i.kind && samePlace(r, i)) && !(kind === i.kind && sameToll(r, i)))
    return 0;
  if (update(r) && near && gap >= 0 && gap < 240 && kind === i.kind) return 100;
  if (gap < (i.day ? -18 : -1) || gap > 72 || (gap > 12 && FRESH.test(r.text) && !MAYBE.test(r.text))) return 0;
  // A shooting and a road crash in the same place are two events, unless they give the same toll.
  if (i.cat === "incident" && kind !== i.kind && !(r.deaths && r.deaths === i.deaths)) return 0;
  const vague = !near && kind in FAMILY && (FAMILY[kind] === FAMILY[i.kind] || !FAMILY[kind]);
  return (
    (near ? 3 : 0) + (kind === i.kind ? 2.5 : vague ? 2 : 0) + (i.kind === "foreign" ? 0.3 : 0) + tolls(r, i) - gap / 48
  );
}
/** Sort reports into events: [{cat, place, items}]. Wikipedia logs each event once, so its entries come first and headlines join them. */
export function incidents(reports) {
  const told = new Set();
  const out = [];
  const by = new Map();
  const order = r => (loose(r) ? 3 : r.via ? 0 : r.place.rough ? 2 : 1);
  const list = reports
    .filter(r => countsAsEvent(r) && !told.has(r.text) && told.add(r.text))
    .sort((a, b) => order(a) - order(b) || a.time - b.time);
  for (const r of list) {
    const cat = family(r);
    const kind = kindOf(r, cat);
    const key = r.place.cc + cat;
    const mates = by.get(key) || by.set(key, []).get(key);
    let best = null;
    let top = 0.5;
    // Wikipedia gives each attack or accident one entry, but logs a flood again every day that it goes on.
    if (!r.via || loose(r) || update(r) || NATURE.has(cat))
      for (const i of mates) {
        const s = fit(r, kind, i);
        if (s > top || (s === 100 && top === 100)) [top, best] = [s, i];
      }
    if (!best) {
      best = { cat, kind, place: r.place, first: r.time, day: r.dayOnly, deaths: 0, tollAt: 0, items: [] };
      mates.push(best);
      out.push(best);
    }
    best.items.push(r);
    if (r.deaths > best.deaths) [best.deaths, best.tollAt] = [r.deaths, r.time];
    if (best.place.rough && !r.place.rough) best.place = r.place; // the first report to say exactly where wins
  }
  return out;
}

/** One event as its reports describe it: what it was, how bad, and how well supported. */
export function describe(items, cat) {
  const outlets = supporters(items);
  const votes = new Map();
  let actorId = null;
  for (const r of items) {
    const k = kindOf(r, cat);
    votes.set(k, (votes.get(k) || 0) + 1);
    if (k === "foreign") actorId ??= link(r.text, r.place).from;
  }
  // Vague reports don't decide the type if others are specific. Of those, take the gravest that at least a third agree on.
  const vague = k => k === "tension" || k === "crash";
  const sure = [...votes].filter(([k]) => !vague(k));
  const pool = sure.length ? sure : [...votes];
  const n = pool.reduce((s, [, v]) => s + v, 0);
  const type =
    pool.filter(([, v]) => v * 3 >= n).sort((a, b) => RULES.kinds[b[0]].base - RULES.kinds[a[0]].base)[0]?.[0] ||
    "tension";
  // With three or more newsrooms giving a toll, one of them alone can't set it.
  const given = [
    ...items
      .reduce((m, r) => (r.deaths ? m.set(r.outlet, Math.max(m.get(r.outlet) || 0, r.deaths)) : m), new Map())
      .values(),
  ].sort((a, b) => b - a);
  const logged = items.filter(r => r.via && r.deaths).sort((a, b) => b.time - a.time)[0]?.deaths;
  const deaths = Math.max(logged || 0, given[given.length > 2 ? 1 : 0] || 0);
  const unsure = deaths > 0 && items.filter(r => r.deaths === deaths).every(r => !r.via && claimed(r.text));
  const claims = items.filter(i => claimed(i.text)).length > items.length / 2;
  const support = claims ? Math.min(1, outlets.length) : outlets.length;
  const ours = items.filter(r => kindOf(r, cat) === type);
  return {
    type,
    cat,
    word: wording(ours.length ? ours : items, type, cat),
    deaths,
    unsure,
    outlets,
    claims,
    support,
    by: type === "foreign" ? actorId : null,
    wide: items.some(i => WIDE.test(i.text)),
    first: Math.min(...items.map(i => i.time)),
    last: Math.max(...items.map(i => i.time)),
  };
}
/** How bad, before asking how sure or how long ago. */
export const severity = (d, type = d.type) =>
  (RULES.kinds[type].base + deathPoints(d.deaths)) * (d.wide ? RULES.wide : 1);
/** The share of its points an event gets for how well supported it is. */
export const trust = d => RULES.support[Math.min(d.support, RULES.support.length) - 1] ?? RULES.support[0];
/** Support in words. Sources can repeat each other, so this never says "confirmed". */
export const backing = d =>
  d.outlets.length < 2
    ? d.outlets.length
      ? `only ${d.outlets[0]} so far`
      : "one report"
    : `${d.outlets.length} sources${d.claims ? ", mostly passing on claims" : ""}`;
/** The headline that speaks for an event: one that says plainly what was done, agrees with the others on what it was and how many died, and is the newest of those. */
function speaker(items, told) {
  const fit = r =>
    (r.reaction ? 0 : 4) +
    (kindOf(r, told.cat) === told.type ? 2 : 0) +
    ((r.deaths || 0) === told.deaths ? 2 : 0) +
    (r.via || deedAt(plain(r.text)) >= 0 ? 2.5 : 0);
  return items.reduce((a, b) => ((fit(b) - fit(a) || b.time - a.time) > 0 ? b : a));
}
/** One map marker per place and category, holding the events there. wars lists countries already at war, where another strike is grave only if people die. */
export function groupReports(reports, wars = {}) {
  const g = new Map();
  for (const i of incidents(reports)) {
    const k = [i.place.lon, i.place.lat, i.cat].join();
    (g.get(k) || g.set(k, { cat: i.cat, place: i.place, list: [] }).get(k)).list.push(i.items);
  }
  return [...g].map(([k, { cat, place, list }]) => {
    const newest = l => Math.max(...l.map(i => i.time));
    const sets = list.sort((a, b) => newest(b) - newest(a));
    const items = sets.flat().sort((a, b) => b.time - a.time);
    const told = sets.map(s => describe(s, cat));
    const dead = Math.max(...told.map(d => (d.unsure ? Math.min(d.deaths, 39) : d.deaths))); // a claim alone never makes an event severe
    const worst = told.reduce((a, b) => (severity(b) > severity(a) ? b : a));
    const lead = speaker(sets[told.indexOf(worst)], worst);
    const sev =
      dead >= 40
        ? 3
        : dead >= 10 ||
            told.some(d => RULES.kinds[d.type].base >= RULES.grave && !(d.type === "foreign" && wars[place.cc]))
          ? 2
          : 1;
    return {
      id: "rep:" + k,
      src: "News reports",
      cat,
      sev,
      title: cut(lead.text, 110).replace(/\.$/, ""),
      place: place.name,
      lon: place.lon,
      lat: place.lat,
      cc: place.cc,
      rough: place.rough,
      time: items[0].time,
      dayOnly: items[0].dayOnly,
      items,
      incidents: sets,
      count: items.length,
      facts: [],
    };
  });
}
/** Which event each report belongs to, so counts elsewhere can be of events, not headlines. */
export function eventOf(events) {
  const m = new Map();
  for (const e of events) (e.incidents || []).forEach((s, n) => s.forEach(i => m.set(i, e.id + "#" + n)));
  return r => m.get(r) || r.text;
}
