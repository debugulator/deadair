// Reads a sentence: what kind of news it is, how many people died, where it happened. Shared by the feeds and the analysis.
import { findPlace } from "./geo.js";

export const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
/* ---------- Headlines ---------- */

const RE = {
  outage:
    /\b(internet (outage|blackout|shutdown|disruption)|network (outage|disruption)|connectivity|power (outage|cut)s?|blackout|undersea cable|submarine cable|cable cut|cyberattack|cyber attack)\b/i,
  disaster:
    /\b(earthquakes?|quake|tsunami|floods?|flooding|wildfires?|bushfires?|hurricane|typhoon|cyclone|landslides?|mudslide|avalanche|eruption|erupts|volcano|tornado(es)?|blizzard|heat ?wave|drought|famine|storm)\b/i,
  conflict:
    /\b(air ?strikes?|air raid|missiles?|rocket (fire|attack)s?|drone (attack|strike)s?|drones|shelling|shelled|bomb(s|ed|ing|ings)?|bombardment|invasion|invades?|troops|offensive|cease-?fire|militants?|insurgents?|rebels|gunmen|warplanes?|war crimes?|martial law|coup|military (strike|attack|operation|action|base)s?|frontline|front line|(attack|strike|strikes|attacks) (on|against|in|near)|terror(ist)? attack|hostages?|blockade)\b/i,
  incident:
    /\b(explosions?|blast|derail(s|ed|ment)?|(plane|helicopter|jet|train|bus|ferry) (crash|crashes|sinks|collision)|(crash(es|ed)?|collision|collapse[sd]?) .*(kill(s|ed|ing)?|dead|dies|died)|(kill(s|ed)?|dead|died) .*(crash(es|ed)?|collisions?|collapse[sd]?)|mass shooting|(building|bridge|roof|dam|mine|tower) collapses?|stampede|crowd crush|evacuat(e|ed|es|ion|ions)|chemical (leak|spill)|capsiz(es|ed)|state of emergency|death toll)\b/i,
};
const NOT =
  /\b(box office|album|season|playoffs?|quarterback|premier league|nba|nfl|recipe|review|opinion|podcast|quiz|stocks?|shares|heart attack|hunger strike|union|walkout|workers strike|ai chatbot|movie|film)\b/i;
const HIT =
  /\b(strikes?|struck|attacks?|bombs?|shells|raids?|invades?)\s+(?!Out\b|Gold\b|Deal\b)\p{Lu}|\bfighting (in|near|around)\b|\b(civilians?|soldiers?|police officers?) (are |were )?(killed|wounded)\b/u;
export const classify = s =>
  NOT.test(s) ? null : Object.keys(RE).find(k => RE[k].test(s)) || (HIT.test(s) ? "conflict" : null);
const WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  dozens: 24,
  scores: 40,
  hundreds: 200,
};
export function deaths(s) {
  let max = 0;
  const n = "(\\d[\\d,]*|" + Object.keys(WORDS).join("|") + ")";
  for (const re of [
    new RegExp(
      n +
        "(?:\\s+(?!and\\b)[\\w-]+){0,3}\\s+(?:are |were |been |is |was |confirmed )*(?:killed|dead|die|dies|died|deaths)\\b",
      "gi",
    ),
    new RegExp(
      "\\b(?:kill(?:s|ed|ing)?|death toll (?:rises|climbs|hits|reaches)(?: to)?)\\s+(?:at least |more than |over |about |nearly |up to )?" +
        n +
        "\\b",
      "gi",
    ),
  ])
    for (const m of s.matchAll(re)) {
      const v = WORDS[m[1].toLowerCase()] || +m[1].replace(/,/g, "");
      if (v < 3000 && !(v >= 1990 && v <= 2030)) max = Math.max(max, v);
    }
  return max;
}
// Reaction and analysis: about an emergency, but not news of one.
const TALK =
  /\b(explain(s|ed|er)?|analy[sz](es|ed|is)|why|how|what to know|briefing|opinion|critici[sz]\w*|condemn\w*|protest\w*|react\w*|hail(s|ed)?|celebrat\w*|defend(s|ed)|summon(s|ed)|polls?|survey|support for|senators?|senate|congress\w*|democrats?|democratic leader|republicans?|lawmakers|dollar|markets?|experts?|dissident|correspondent|foreign minister|diplomat\w*|remain calm|suggest(s|ed)|hints?|legality|speaks|discuss\w*|solidarity|in talks|rais(?:es|ing) questions?|misinformation|commentary|has fined|arms production)\b|^In 20\d\d,/i;
/** Turn a headline into a report: what kind of thing, where, and how bad. */
export function report(h) {
  const kind = h.kind || classify(h.text);
  if (!kind) return { ...h, kind: null };
  // A strike by a country isn't a strike on it, so nationalities don't count, and the US comes last.
  const war = kind === "conflict";
  const talk = !!h.live && TALK.test(h.text);
  let place = war
    ? findPlace(h.text, { avoid: "US", strict: true }) ||
      (/\b(in|at|near)\s+\p{Lu}/u.test(h.text) && !findPlace(h.text, { avoid: "US" })
        ? findPlace(h.text, { strict: true })
        : null)
    : findPlace(h.text);
  if (!place || place.rough)
    for (const t of h.topics || []) {
      const p = findPlace(t);
      if (p && (!place || (!p.rough && p.cc === place.cc))) {
        place = p;
        break;
      }
    }
  return { ...h, kind, talk, place, deaths: deaths(h.text) };
}
/** Which kind of natural disaster a report is about. */
export function disasterCat(s) {
  return /quake|tsunami/i.test(s)
    ? "quake"
    : /flood|landslide|mudslide/i.test(s)
      ? "flood"
      : /fire/i.test(s)
        ? "fire"
        : /hurricane|typhoon|cyclone|storm/i.test(s)
          ? "storm"
          : /erupt|volcano/i.test(s)
            ? "volcano"
            : /drought|famine/i.test(s)
              ? "drought"
              : "incident";
}
/* ---------- Bluesky ---------- */

/** Some accounts mark every post as English. Four or more common French, Spanish, German or Portuguese words mean it isn't. */
export const foreign = s =>
  (
    s.match(
      /(?<![\p{L}'’])(?:les|une|dans|après|contre|pour|sur|avec|vont|est|sont|qui|aux|los|las|una|para|por|del|con|que|der|die|das|und|ist|nicht|mit|von|auf|não|uma|dos)(?![\p{L}])/gu,
    ) || []
  ).length >= 4;
