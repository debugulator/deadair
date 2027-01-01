// Reads a sentence: what kind of news it is, how many people died, where it happened. Shared by the feeds and the analysis.
import { ctry, findPlace, mentions, placeIn } from "./geo.js";
import { plain, labour, happened, past, reacts, deedAt } from "./happened.js";

export const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
/* ---------- Headlines ---------- */

const RE = {
  outage:
    /\b(internet (outage|blackout|shutdown|disruption)|network (outage|disruption)|(?:loss|lost|losing|collapse|drop|decline|disrupt\w*|restor\w+|cut) .{0,40}connectivity|connectivity .{0,40}(?:loss|lost|collapse[sd]?|drop(?:s|ped)?|disrupt\w*|restored|cut)|power (outage|cut)s?|blackout|undersea cable|submarine cable|cable cut|cyberattack|cyber attack)\b/i,
  disaster:
    /\b(earthquakes?|quake|tsunami|floods?|flooding|wildfires?|(?:bush|brush|forest|grass) ?fires?|hurricane|typhoon|cyclone|landslides?|mudslide|avalanche|eruption|erupts|volcano|tornado(es)?|blizzard|heat ?wave|drought|famine|storms?|nor.?easter)\b/i,
  conflict:
    /\b(air ?strikes?|air raid|(?:heavy|fierce|deadly|border) (?:fighting|clashes)|missiles?|rockets? (fired?|attacks?|hits?|strikes?|lands?)|drone (attack|strike)s?|drones|shelling|shelled|bomb(s|ed|ing|ings)?|bombardment|invasion|invades?|troops|offensive|cease-?fire|militants?|insurgents?|rebels|gunmen|warplanes?|war crimes?|martial law|coup|military (strike|attack|operation|action|base)s?|frontline|front line|(attack|strike|strikes|attacks) (on|against|in|near|across)|displaced\b.{0,40}\battacks|(?:naval|sea) mines?|fighting (?:breaks? out|broke out|rages|raged)|(?:attack )?drones? .{0,30}airspace|terror(ist)? attack|hostages?|blockade|(?:struck|bombed|shelled) (?:an?|the) (?:\w+ ){0,3}(?:base|facility|facilities|port|shipyard|airport|hospital|school|market|village|convoy|refinery|depot|plant|city|town))\b/i,
  incident:
    /\b(explosions?|blast|derail(s|ed|ment)?|(plane|helicopter|jet|train|bus|ferry) (crash|crashes|sinks|collision)|(crash(es|ed)?|collision|collapse[sd]?) .*(kill(s|ed|ing)?|dead|dies|died)|(kill(s|ed)?|dead|died)\b.*(crash(es|ed)?|collisions?|collapse[sd]?)|mass shooting|(building|bridge|roof|dam|mine|tower) collapses?|stampede|crowd crush|evacuat(e|ed|es|ion|ions)|chemical (leak|spill)|(?:\w*boat|vessel|ship|canoe|dinghy) .{0,60}(?:sinks?|sank|overturn(?:s|ed))|capsiz(es|ed)|state of emergency|death toll)\b/i,
};
const NOT =
  /\b(box office|album|season|playoffs?|quarterback|premier league|nba|nfl|recipe|review|opinion|podcast|quiz|stocks?|shares|heart attack|hunger strike|union|walkout|workers strike|ai chatbot|movie|film|cartoon)\b/i;
const HIT =
  /\b(strikes?|struck|attacks?|attacked|bombs?|bombed|shells|shelled|raids?|invades?)\s+(?:(?:the|\p{Ll}+ern)\s+)*(?!Out\b|Gold\b|Deal\b|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b)\p{Lu}|\bfighting (in|near|around)\b|\b(civilians?|soldiers?|police officers?) (are |were )?(killed|wounded)\b/u;
// Killings that never use a military word: "Soldiers kill 12 villagers", "20 dead in communal clashes".
const FORCES =
  "(?:forces|army|military|soldiers|troops|air force|militants|gunmen|fighters|bandits|jihadists|insurgents|rebels|militia(?:s|men)?|paramilitar\\w+|junta|settlers|colonizers|boko haram|iswap|al-?shabaab|rsf|taliban)";
const VICTIMS = "(?:soldiers|troops|civilians|villagers|fighters|militants|peacekeepers|palestinians)";
const SLAIN = new RegExp(
  `\\b${FORCES}\\b[^.,;]{0,30}\\bkill(?:s|ed)?\\b|\\bstrikes?\\b[^.,;]{0,40}\\bkill(?:s|ed)\\b|\\bkill(?:s|ed)? (?:[\\w-]+ ){0,3}${VICTIMS}\\b|\\b${VICTIMS} (?:are |were )?(?:killed|wounded)\\b`,
  "i",
);
const BATTLE =
  /\b(clash(?:es)?|ambush(?:es|ed)?|massacre[sd]?|(?:inter-?communal|communal|ethnic|sectarian|tribal|militia) (?:violence|fighting|attacks?))\b/i;
const HURT = /\b(kill(?:s|ed|ing)?|dead|dies|died|deaths|wound(?:s|ed)|injur(?:es|ed))\b/i;
const WRECK =
  /\b(?:truck|lorry|tanker|trailer|vehicle|minibus|van|coach|bus|train)\b.{0,60}\b(?:overturn|plung|collid)\w*/i;
const FEUD = /\b(?:dispute|feuds?|cattle raids?|rustl\w+|revenge|reprisals?|mob)\b/i;
/** What the plain word lists miss. A shooting or a road accident needs several deaths, so that everyday crime and traffic stay out. */
function lesser(s) {
  if (SLAIN.test(s) || (BATTLE.test(s) && HURT.test(s))) return "conflict";
  const n = deaths(s);
  if (n >= 5 && FEUD.test(s)) return "conflict";
  return (n >= 2 && /\bshoot(?:ing|out)s?\b/i.test(s)) || (n >= 5 && WRECK.test(s)) ? "incident" : null;
}
const classify = s =>
  NOT.test(s) || labour(s) ? null : Object.keys(RE).find(k => RE[k].test(s)) || (HIT.test(s) ? "conflict" : lesser(s));
/** Take out figures of speech: supporters storm a stadium, fighting erupts, and a candidate wins by a landslide. */
const literal = t =>
  t
    .replace(
      /\b(supporters|fans|protest\w+|police|troops|soldiers|gunmen|crowds?|mobs?|militants|fighters|rioters|activists|students|forces|residents|youths?|rebels|settlers) storm(?:s|ed|ing)?\b/gi,
      "$1 rush",
    )
    .replace(
      /\b(fighting|clash(?:es)?|violence|protests?|gunfire|battles?|unrest|war|riots?|row|feud|anger|brawls?|debate|controversy|outrage|applause|crisis|dispute|tensions?) (?:has |have )?erupt\w*/gi,
      "$1 breaks out",
    )
    .replace(/\b(?:bitter|verbal|personal|scathing|online|media) (?:attacks?|assaults?) on\b/gi, "criticism of")
    .replace(
      /\b(shark|monkey|dog|bear|crocodile|elephant|lion|tiger|leopard|snake|hippo|wolf|bee) attack(?:s|ed)?\b/gi,
      "$1 mauling",
    )
    .replace(
      /\b(Colorado|Carolina|Miami|Tulsa|Seattle|Iowa State|San Jose|Oklahoma City) (?:Avalanche|(?:Golden )?Hurricanes?|Storm|Cyclones|Earthquakes|Thunder|Heat)\b/g,
      "$1",
    ) // sports teams
    .replace(/\blandslide (?=win|victory|vote|election|defeat|majority)/gi, "")
    .replace(
      /\b(win\w*|won|victor\w*|elect\w*|presiden\w*|votes?|polls?|part(?:y|ies))\b(.{0,60}) (?:by|in) (?:a )?landslide\b/gi,
      "$1$2",
    );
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
    "(?:\\s+(?!and\\b)[\\w-]+){0,3}\\s+(?:are |were |been |is |was |confirmed )*(?:killed|dead|deceased|die|dies|died|deaths)\\b",
  "\\bkill(?:s|ed|ing)?\\s+" + SOME + NUM,
  "\\bdeaths of " + SOME + NUM,
  "\\bclaim(?:s|ed)?\\s+" + SOME + NUM + "\\+?\\s+lives\\b",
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
  /\b(explain(s|ed|er)?|analy[sz](es|ed|is)|why|how|what to know|briefing|opinion|critici[sz]\w*|condemn\w*|protest\w*|react\w*|hail(s|ed)?|celebrat\w*|defend(s|ed)|summon(s|ed)|polls?|survey|support for|senators?|senate|congress\w*|democrats?|democratic leader|republicans?|lawmakers|dollar|markets?|experts?|dissident|correspondent|foreign minister|diplomat\w*|remain calm|suggest(s|ed)|hints?|legality|speaks|discuss\w*|solidarity|in talks|rais(?:es|ing) questions?|misinformation|commentary|has fined|arms production)\b|^In 20\d\d,|\?["”’']?$|\b(?:no need to|premature)\b/i;
// More of the same about fighting. In a flood, "urges people to leave" is news, so these only count for conflict.
const RESPONSE =
  /\b(urges?|urged|calls? (?:for|on)|called (?:for|on)|backs|decr(?:y|ies|ied)|demands?|slams?|welcomes?|barbaric|international law|responds?|fears? of|stance|condolences)\b/i;
/** True when the response comes first. "Russia launches a massive attack. Officials urge people to seek shelter" is news of the attack. */
function answers(t) {
  const said = t.search(RESPONSE);
  const done = deedAt(t);
  return said >= 0 && !(done >= 0 && done < said);
}
// "A cyberattack paralyzes the registry and raises questions": what was cut off comes first, so it's news of that.
const CUT = /\b(?:causing|leaves?|leaving|left|paraly[sz](?:es?|ed|ing)|knock(?:s|ed|ing)? out|cut(?:s|ting)? off)\b/i;
function cutFirst(t) {
  const at = t.search(CUT);
  return at >= 0 && at < t.search(TALK);
}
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
        return more?.cc === p.cc && (p.rough || !more.rough) ? more : p;
      }
    }
  }
  return null;
}
const AMERICAN =
  /\bUS (?:military|forces|army|navy|air force|marines|troops|warships?|(?:air ?)?strikes?|attacks?|launch\w*|carri\w+)\b/i;
/** Where a report of fighting happened. A strike by a country isn't a strike on it, so nationalities don't count, and the US comes last. */
function battlefield(t) {
  const place =
    findPlace(t, { avoid: "US", strict: true }) ||
    (/\b(in|at|near)\s+\p{Lu}/u.test(t) && !findPlace(t, { avoid: "US" }) ? findPlace(t, { strict: true }) : null);
  const hit = target(t);
  if (!hit && place?.cc === "US" && place.rough && AMERICAN.test(t)) return null; // somewhere abroad that it doesn't name
  return hit && (hit.cc !== place?.cc || (place.rough && !hit.rough)) ? hit : place;
}
/** Local newsrooms rarely say which country they mean. "In Niger" means Niger State to a Nigerian one, and no place at all means home. */
function atHome(place, t, { home, local }) {
  const here = placeIn(home, t);
  if (here && (!place || here.called || (place.rough && (here.sure || place.cc === home)))) return here.place;
  if (place || !local || !ctry.has(home) || mentions(t).some(m => m.cc !== home)) return place;
  const { name, cc, lon, lat } = ctry.get(home);
  return { name, cc, lon, lat, rough: true };
}
/**
 * Turn a headline into a report: what kind of thing, where, and how bad.
 * old means a round-up, an anniversary or an old case, and is known even when there's no kind. aside means that it mentions an event without being news of one.
 * reaction means that all it says is what someone thinks or does about an event. Nothing is hidden for that. It only keeps such a headline from speaking for its story.
 */
export function report(h) {
  const t = literal(plain(h.text));
  const kind = h.kind || classify(t);
  const old = !!h.live && past(h.text, h.time);
  if (!kind) return { ...h, kind: null, old, reaction: !!h.live && reacts(h.text) };
  const talk =
    !!h.live &&
    ((TALK.test(t) && !(kind === "outage" && cutFirst(t))) || (kind === "conflict" && answers(t) && !deaths(t)));
  let place = kind === "conflict" ? battlefield(t) : findPlace(t, { strict: !!h.live });
  if (!place || place.rough)
    for (const x of h.topics || []) {
      const p = findPlace(x);
      if (p && (!place || (!p.rough && p.cc === place.cc))) {
        place = p;
        break;
      }
    }
  if (h.home) place = atHome(place, t, h);
  const aside = !happened(h.text, { ...h, kind });
  return {
    ...h,
    kind,
    talk,
    old,
    aside,
    reaction: !!h.live && reacts(h.text, { ...h, kind }),
    place,
    deaths: deaths(t),
  };
}
const ORDERS =
  /\b(?:evacuat\w+|shelter in place|state of emergency|(?:thousands|hundreds|residents|families|civilians) (?:flee|fled))\b/i;
const WARNING =
  /\b(?:tsunami|flood|storm|tornado|hurricane|typhoon|cyclone|avalanche|fire|heat|weather|red|air raid) (?:warnings?|alerts?|emergency)\b|\bwarn(?:s|ed|ing)? of (?:\w+ ){0,3}(?:tsunami|floods?|flooding|storms?|eruption|avalanches?|landslides?)\b|\b(?:avoid all (?:non-?essential )?|do not )travel\b/i;
/** News that must never be hidden, however it's worded: people have just died, or are being told to leave, or an official warning is out. */
export const vital = r => !r.old && !r.reaction && (r.deaths > 0 || ORDERS.test(r.text) || WARNING.test(r.text));
const PAUSE =
  /\b(?:cease-?fire|truce|pause in fighting)\b.{0,80}\b(?:beg[aiu]ns?|starts?|started|tak(?:es|en) effect|took effect|holds?|ends?|ended|collaps\w+|broken)\b|\b(?:beg[au]n|enters?|announces?|agrees?(?: to| on)?|declares?) .{0,40}\b(?:cease-?fire|truce|pause in fighting)\b/i;
/** For lists: news of something that happened or is about to. It doesn't need a place, outages count, and so does a ceasefire that begins or breaks. */
export const isNews = r =>
  !!r.kind && ((!r.talk && !r.aside) || vital(r) || (!r.old && !r.talk && r.kind === "conflict" && PAUSE.test(r.text)));
/** For ratings: something of a known kind that happened somewhere. Outages and politics have their own rules. */
export const countsAsEvent = r =>
  !!r.place && !r.talk && !r.aside && !!r.kind && r.kind !== "outage" && r.kind !== "civic";
/** Which kind of natural disaster a report is about. */
export function disasterCat(s) {
  return /quake|tsunami/i.test(s)
    ? "quake"
    : /flood|landslide|mudslide|rockslide|avalanche/i.test(s)
      ? "flood"
      : /fire/i.test(s)
        ? "fire"
        : /hurricane|typhoon|cyclone|storm|tornado|blizzard|nor.?easter/i.test(s)
          ? "storm"
          : /erupt|volcano/i.test(s)
            ? "volcano"
            : /drought|famine/i.test(s)
              ? "drought"
              : /heat ?wave|extreme heat/i.test(s)
                ? "heat"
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
