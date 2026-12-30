// Reads a sentence: what kind of news it is, how many people died, where it happened. Shared by the feeds and the analysis.
import { findPlace } from "./geo.js";
import { plain, labour, happened } from "./happened.js";

export const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
/* ---------- Headlines ---------- */

const RE = {
  outage:
    /\b(internet (outage|blackout|shutdown|disruption)|network (outage|disruption)|connectivity|power (outage|cut)s?|blackout|undersea cable|submarine cable|cable cut|cyberattack|cyber attack)\b/i,
  disaster:
    /\b(earthquakes?|quake|tsunami|floods?|flooding|wildfires?|(?:bush|brush|forest|grass) ?fires?|hurricane|typhoon|cyclone|landslides?|mudslide|avalanche|eruption|erupts|volcano|tornado(es)?|blizzard|heat ?wave|drought|famine|storms?|nor.?easter)\b/i,
  conflict:
    /\b(air ?strikes?|air raid|missiles?|rocket (fire|attack)s?|drone (attack|strike)s?|drones|shelling|shelled|bomb(s|ed|ing|ings)?|bombardment|invasion|invades?|troops|offensive|cease-?fire|militants?|insurgents?|rebels|gunmen|warplanes?|war crimes?|martial law|coup|military (strike|attack|operation|action|base)s?|frontline|front line|(attack|strike|strikes|attacks) (on|against|in|near)|terror(ist)? attack|hostages?|blockade|(?:struck|bombed|shelled) (?:an?|the) (?:\w+ ){0,3}(?:base|facility|facilities|port|shipyard|airport|hospital|school|market|village|convoy|refinery|depot|plant|city|town))\b/i,
  incident:
    /\b(explosions?|blast|derail(s|ed|ment)?|(plane|helicopter|jet|train|bus|ferry) (crash|crashes|sinks|collision)|(crash(es|ed)?|collision|collapse[sd]?) .*(kill(s|ed|ing)?|dead|dies|died)|(kill(s|ed)?|dead|died) .*(crash(es|ed)?|collisions?|collapse[sd]?)|mass shooting|(building|bridge|roof|dam|mine|tower) collapses?|stampede|crowd crush|evacuat(e|ed|es|ion|ions)|chemical (leak|spill)|capsiz(es|ed)|state of emergency|death toll)\b/i,
};
const NOT =
  /\b(box office|album|season|playoffs?|quarterback|premier league|nba|nfl|recipe|review|opinion|podcast|quiz|stocks?|shares|heart attack|hunger strike|union|walkout|workers strike|ai chatbot|movie|film)\b/i;
const HIT =
  /\b(strikes?|struck|attacks?|bombs?|shells|raids?|invades?)\s+(?!Out\b|Gold\b|Deal\b)\p{Lu}|\bfighting (in|near|around)\b|\b(civilians?|soldiers?|police officers?) (are |were )?(killed|wounded)\b/u;
const classify = s =>
  NOT.test(s) || labour(s) ? null : Object.keys(RE).find(k => RE[k].test(s)) || (HIT.test(s) ? "conflict" : null);
const ONES =
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const WORDS = {
  ...Object.fromEntries(ONES.map((w, i) => [w, i + 1])),
  ...Object.fromEntries(
    TENS.flatMap((t, i) => [...ONES.slice(0, 9).map((o, j) => [`${t}-${o}`, (i + 2) * 10 + j + 1]), [t, (i + 2) * 10]]),
  ),
  dozens: 24,
  scores: 40,
  hundreds: 200,
};
const NUM =
  "(?<![\\w-])(\\d[\\d,]*|" +
  Object.keys(WORDS)
    .sort((a, b) => b.length - a.length)
    .join("|") +
  ")(?![\\w-])";
const SOME = "(?:at least |more than |over |about |nearly |around |up to )?";
const TOLLS = [
  NUM +
    "(?:\\s+(?!and\\b)[\\w-]+){0,3}\\s+(?:are |were |been |is |was |confirmed )*(?:killed|dead|die|dies|died|deaths)\\b",
  "\\bkill(?:s|ed|ing)?\\s+" + SOME + NUM,
  "\\bdeaths of " + SOME + NUM,
  "\\bdeath toll\\b[^.]{0,140}?\\b(?:to|at|reach(?:es|ed)|hits?|passes) " + SOME + NUM,
].map(x => new RegExp(x, "gi"));
/** The highest number of deaths a text gives. */
export function deaths(s) {
  let max = 0;
  const t = s.replace(/, including [^,.]{1,90},/gi, ""); // "Nineteen people, including five children, are killed"
  for (const re of TOLLS)
    for (const m of t.matchAll(re)) {
      const v = WORDS[m[1].toLowerCase()] || +m[1].replace(/,/g, "");
      if (v < 3000 && !(v >= 1990 && v <= 2030)) max = Math.max(max, v);
    }
  return max;
}
// Reaction and analysis: about an emergency, but not news of one.
const TALK =
  /\b(explain(s|ed|er)?|analy[sz](es|ed|is)|why|how|what to know|briefing|opinion|critici[sz]\w*|condemn\w*|protest\w*|react\w*|hail(s|ed)?|celebrat\w*|defend(s|ed)|summon(s|ed)|polls?|survey|support for|senators?|senate|congress\w*|democrats?|democratic leader|republicans?|lawmakers|dollar|markets?|experts?|dissident|correspondent|foreign minister|diplomat\w*|remain calm|suggest(s|ed)|hints?|legality|speaks|discuss\w*|solidarity|in talks|rais(?:es|ing) questions?|misinformation|commentary|has fined|arms production)\b|^In 20\d\d,/i;
// "Strikes on Havana", "attack against Cuba": what the violence was aimed at. This beats any other place in the sentence.
const AIMED =
  /\b(?:air ?strikes?|strikes?|attacks?|raids?|bombings?|bombardment|assaults?|offensive|invasion|missiles?|war)\s+(?:on|against|of)\s+/gi;
function target(t) {
  for (const m of t.matchAll(AIMED)) {
    const words = t
      .slice(m.index + m[0].length)
      .split(/[.,;:—]/)[0]
      .split(" ");
    // The first place after "strikes on" is the target. Two more words can make it exact, as in "the northern Gaza Strip".
    for (let n = 1; n <= Math.min(words.length, 9); n++) {
      const p = findPlace(words.slice(0, n).join(" "), { strict: true });
      if (p) {
        const more = findPlace(words.slice(0, n + 2).join(" "), { strict: true });
        return more?.cc === p.cc ? more : p;
      }
    }
  }
  return null;
}
/** Where a report of fighting happened. A strike by a country isn't a strike on it, so nationalities don't count, and the US comes last. */
function battlefield(t) {
  const place =
    findPlace(t, { avoid: "US", strict: true }) ||
    (/\b(in|at|near)\s+\p{Lu}/u.test(t) && !findPlace(t, { avoid: "US" }) ? findPlace(t, { strict: true }) : null);
  const hit = target(t);
  return hit && hit.cc !== place?.cc ? hit : place;
}
/** Turn a headline into a report: what kind of thing, where, and how bad. aside means that it mentions an event without being news of one. */
export function report(h) {
  const t = plain(h.text);
  const kind = h.kind || classify(t);
  if (!kind) return { ...h, kind: null };
  const talk = !!h.live && TALK.test(t);
  let place = kind === "conflict" ? battlefield(t) : findPlace(t, { strict: !!h.live });
  if (!place || place.rough)
    for (const x of h.topics || []) {
      const p = findPlace(x);
      if (p && (!place || (!p.rough && p.cc === place.cc))) {
        place = p;
        break;
      }
    }
  return { ...h, kind, talk, aside: !happened(h.text, { ...h, kind }), place, deaths: deaths(t) };
}
/** Which kind of natural disaster a report is about. */
export function disasterCat(s) {
  return /quake|tsunami/i.test(s)
    ? "quake"
    : /flood|landslide|mudslide/i.test(s)
      ? "flood"
      : /fire/i.test(s)
        ? "fire"
        : /hurricane|typhoon|cyclone|storm|tornado|blizzard|nor.?easter/i.test(s)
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
