// Tells news that something happened from everything else that mentions violence: reaction, warnings, history, supplies and pay strikes.
// A headline has to say that it happened before it can become an event, because a violent word next to a place name proves nothing.

/** Full stops in "U.S." and "Dec." look like the end of a sentence, so take them out before reading one. */
export const plain = t =>
  t
    .replace(/\bU\.\s?S\.(?:\s?A\.)?/g, "US")
    .replace(/\bU\.\s?K\./g, "UK")
    .replace(/\bU\.\s?N\./g, "UN")
    .replace(/\b(Gov|Sen|Rep|Gen|Sgt|Lt|Col|Maj|Capt|Dr|Mr|Mrs|Ms|St|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec)\./g, "$1");

const PAY =
  /\b(workers?|unions?|nurses|teachers|pilots|doctors|drivers|staff|crews?|dockers|walkout|pay dispute)\b.{0,90}\bstrikes?\b|\bstrikes?\b.{0,40}\b(workers?|unions?|pay|wages)\b|\b(general|full|hunger|one-hour|\w+-day|nationwide) strikes?\b/i;
const WEAPON =
  /\b(air ?strikes?|air raids?|missiles?|drones?|rockets?|shelling|bomb\w*|warplanes?|gunm[ae]n|troops)\b/i;
/** A strike over pay, not a strike on a target. */
export const labour = t => PAY.test(t) && !WEAPON.test(t) && !HARM.test(t);

const HARM =
  /\b(kills|killed|killing|dead|deceased|died|dies|deaths|wounds|wounded|injures|injured|injuring|hospitali[sz]ed|casualties)\b/i;
const DEED =
  /\b(struck|used .{0,60}\bto strike|hit (?!back|out|record|by the)|bombed|bombs fell|shots? (?:were |was )?fired|shelled|attacked|targeted|storms|stormed|explodes?|exploded|detonate[sd]|shot|opens fire|opened fire|gunfire|abducts|abducted|kidnaps|kidnapped|invades|invaded|seizes|seized|captures|captured|intercepts|intercepted|shoots down|downs|downed|crossed into|strayed|violates|violated|(?:heavy|fierce|deadly) fighting|fighting (?:erupts|erupted|breaks out|broke out|rages|raged)|clash(?:es|ed)?|crash(?:es|ed)?|collapse[sd]|derails|derailed|sank|sinks|sunk|capsizes|capsized|evacuat\w+|destroys|destroyed|damages|damaged|fell (?:in|on)|launches|launched|fired (?:at|on|into|at least|\d+|dozens|several|missiles|rockets|drones)|enter(?:s|ed) \w+(?:'s|’s)? airspace|(?:explosions?|blasts?) (?:\w+ ){1,4}(?:rocks?|rocked|shakes?|shook)|(?:thousands|hundreds|residents|families|civilians) (?:flee|fled)|(?:explosions?|blasts?|gunfire|sirens) (?:is |are |was |were )?(?:heard|reported|rocks?|rocked|shakes?|shook)|trapped|displaced|caught fire|paraly[sz]e[sd]|(?:sen(?:ds?|t|ding)|mass(?:es|ed)|mobili[sz]e[sd]) (?:[\w,]+ ){0,3}troops|declare[sd])\b/i;
/** Where in a text something is said to have been done, or -1. */
export const deedAt = t => t.search(DEED);
const NOW =
  /\b(?:strikes|attacks|hits|targets|raids|bombs|shells|rocks|slams)\s+(?:(?:the|a|an|\p{Ll}+ern)\s+)*(?:\p{Lu}|\p{Ll}+ (?:base|port|city|town|village|plant|facility|building|market|hospital|school))/u;
const THEY =
  /\b(?:missiles|drones|rockets|jets|warplanes|planes|bombers|forces|troops|soldiers|fighters|gunmen|militants|rebels|police)\s+(?:strike|attack|hit|target|bomb|raid|kill|pound|shell|storm|fire|open fire|wound|injure)\b/i;
const NAMED =
  /\b(attack|air ?strikes?|strikes?|raids?|bombings?|shootings?|stabbings?|blasts?|explosions?|shelling|ambush|stampede|crowd crush|crash|collapse|shipwreck|attacks)\s+(?:on|in|at|near|against|across|outside|south|north|east|west|overnight|kills?|leaves?)\b/i;
// Old news, round-ups and running totals. They have places and death tolls, but the event isn't new.
const BEFORE =
  /\b(?:19|20)\d\d\b|\b9\/11\b|\b(anniversary|decades? ago|years? (?:ago|later|after)|a year (?:ago|on)|last (?:week|month|year|spring|summer|autumn|winter)|earlier this (?:month|year)|year in review|in review:|(?:you|we) read most|most[- ]read|timeline|recap|(?:second|third|fourth|fifth|\w+th) year of|look(?:s|ing)? back|main stories|drawing to a close|since the (?:start|beginning|outbreak) of|(?:death )?toll from the .{0,40}\bwar\b|gone cold|cold case|every (?:day|week|month|year)|(?:a|per) (?:day|week|month)(?!['’]s))\b/i;
const SPARED =
  /\b(escape[sd]|avoided|spared|averted|foil(?:s|ed)|thwart(?:s|ed)|narrowly miss\w*|drills?|exercises?|simulat\w+)\b/i;
// Getting ready for a disaster, or helping after one somewhere else.
const READY =
  /\b(preparedness|prepar(?:es?|ing) (?:to|for)|readiness|resilien\w+|donat\w+|humanitarian aid|early warning|insurance|technology|loans?|compensation|fund our|rising seas|bill to protect)\b|\b(?:adds?|gives?|pledges?|allocates?|approves?)\b.{0,20}[$€£]/i;
// Handing captured soldiers back is news, but nobody is attacking anyone.
const SWAP =
  /\b(?:exchang\w*|swap\w*)\b.{0,60}\b(?:prisoners?|captives?|captured|detainees|bodies|pows?)\b|\b(?:prisoners?|captives?|captured|detainees|bodies|pows?)\b.{0,60}\b(?:exchang\w*|swap\w*)\b/i;
const CROWD =
  /\b(?:rall(?:y|ies|ied|ying)|march(?:es|ed|ing)?|vigils?|gather(?:s|ed)?)\b.{0,60}\b(?:against|over|in support|to oppose)\b/i;

// "A New Year ceasefire began after both sides accused each other of deadly strikes": the news is the ceasefire, and the strikes are older.
const TRUCE = /^(?:an? |the )?(?:[\w.'’-]+ ){0,5}(?:cease-?fire|truce)\b/i;
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** True when the text gives a date more than three days before it was posted. */
export function dated(t, time) {
  const m = /\b(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})\b(?!,? ?\d{3})/.exec(t);
  if (!m || !time) return false;
  const at = y => Date.UTC(y, MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), +m[2], 23, 59);
  const y = new Date(time).getUTCFullYear();
  const d = at(y) > time + 3 * 864e5 ? at(y - 1) : at(y);
  return time - d > 3 * 864e5 && time - d < 330 * 864e5;
}
/** Old news: a round-up, an anniversary or an old case. It doesn't need to know what kind of news it is, so every live headline can be asked. */
export const past = (text, time) => {
  const t = plain(text);
  return BEFORE.test(t) || dated(t, time);
};
// What people say or do about an event, and the words that lead back to the event itself.
const REACTS =
  /\b(recall(?:s|ed|ing)? .{0,30}\b(?:ambassador|envoy)|condemn\w*|denounc\w*|decr(?:y|ies|ied)|vow(?:s|ed)|defends?|defended|defending|voic(?:e|es|ed) .{0,25}\b(?:support|alarm|concern)|express(?:es|ed)? .{0,25}\b(?:concern|support|solidarity)|(?:show|renew)(?:s|ed)? .{0,25}\b(?:support|opposition)|scrutiny|questions?|slam(?:s|med)|applauds?|backs|rationales?|justification|assessment|what happens next|dilemma|stance|statement)\b/i;
const BACK = /\b(?:after|over|following|on|about|against|to|of|for|amid)\s/i;
/**
 * True for a headline that only reacts to something. The part that reacts is taken out, along with what it leads back to ("over the strikes on Cuba"),
 * and the question is whether anything is left that happened. "Israel strikes Beirut as Netanyahu vows more" is still news.
 */
export function reacts(text, r = {}) {
  const t = plain(text);
  if (!REACTS.test(t)) return false;
  const left = t
    .split(/[.;:]\s+|,?\s+(?:as|while|and|but)\s+(?=\p{Lu})/u)
    .filter(part => {
      const m = REACTS.exec(part);
      return !m || (BACK.test(part.slice(0, m.index)) && happened(part.slice(0, m.index), { ...r, live: true }));
    })
    .join(". ")
    .replace(/\b(?:after|following|in (?:the )?(?:wake|aftermath) of|in response to|over)\s.*$/i, ""); // what it's a reaction to
  return !left || !happened(left, { ...r, live: true });
}
const total = t =>
  /\b(?:death toll|toll|deaths)\b.{0,80}\bsince\b|\bsince the (?:start|beginning) of the war\b/i.test(t);

/** Whether a report states that something of this kind has just happened. Entries in Wikipedia's daily log always do, unless they give a running total. */
export function happened(text, { kind, live, time }) {
  const t = plain(text);
  if (!live) return !total(t);
  if (past(text, time) || SPARED.test(t)) return false;
  if (kind === "conflict" && TRUCE.test(t)) return false;
  if (kind === "disaster" && READY.test(t) && !HARM.test(t)) return false;
  if (kind === "disaster" || kind === "outage") return true;
  const other = [CROWD, SWAP].map(re => t.search(re)).filter(i => i >= 0);
  if (other.length && !HARM.test(t) && !(deedAt(t) >= 0 && deedAt(t) < Math.min(...other))) return false;
  return (
    HARM.test(t) ||
    DEED.test(t) ||
    NOW.test(t) ||
    THEY.test(t.replace(/\bwhen(?:ever)?\b[^.,]*/gi, "")) ||
    NAMED.test(t)
  );
}

// Being told that something may happen isn't the same as it happening.
const AHEAD =
  /\b(will|could|may|might|expected|forecast\w*|risk\w*|warn\w*|watch(?:es)?|threat\w*|brac(?:e|es|ing)|prepar\w+|ahead of|incoming|oncoming|heading|barrel(?:s|ing)|approach\w*)\b/i;
const CAME =
  /\b(hit|struck|flooded|knocked|damaged|destroyed|inundated|swept|battered|spread|burned|grew|broke|shot|shakes|shook|erupted)\b/i;
/** True for a forecast or warning of a natural disaster that hasn't done anything yet. "Will spread" and "about to hit" aren't in the past. */
export const ahead = text =>
  AHEAD.test(text) && !HARM.test(text) && !CAME.test(text.replace(/\b(?:will|could|may|might|would|to)\s+\w+/gi, ""));
