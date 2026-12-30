// Official travel warnings from three governments, put on one scale. Each one is written for its own citizens, so none of them rates its own country.
import { DAY } from "../core/time.js";
import { RULES } from "./rules.js";

const US = ["", "Exercise normal precautions", "Exercise increased caution", "Reconsider travel", "Do not travel"];
const CA = [
  "Take normal security precautions",
  "Exercise a high degree of caution",
  "Avoid non-essential travel",
  "Avoid all travel",
];
/** Every warning for one country: {by, words, pts, whole, unclear, changed, url, old}. whole is what it's worth everywhere in the country, and unclear means that some parts are worse but the list doesn't say which. old means the list it came from has gone stale, so it's shown but not counted. */
export function warningsFor(cc, { advice = {}, travel }, now = Date.now()) {
  const out = [];
  const uk = advice[cc];
  const us = travel?.us?.list[cc];
  const ca = travel?.ca?.list[cc];
  const stale = p => now - Date.parse(p.made) > RULES.stale * DAY;
  if (us)
    out.push({
      by: "US State Department",
      words: `Level ${us[0]}: ${US[us[0]].toLowerCase()}`,
      pts: us[0] >= 3 ? RULES.advice[us[0]] : 0,
      whole: us[0] >= 3 ? RULES.advice[us[0]] : 0,
      unclear: us[0] === 2,
      changed: Date.parse(us[1]),
      url: us[2],
      old: stale(travel.us) && travel.us.made,
    });
  if (uk?.level !== undefined)
    out.push({
      by: "UK Foreign Office",
      words: uk.words.join(". "),
      pts: RULES.advice[uk.level],
      whole: uk.level >= 3 ? RULES.advice[uk.level] : 0,
      unclear: uk.level > 0 && uk.level < 3 && !uk.parts?.length,
      changed: uk.changed,
      note: uk.note,
      url: uk.url,
      old: false,
    });
  if (ca)
    out.push({
      by: "Global Affairs Canada",
      words: CA[ca[0]] + (ca[1] ? ". Parts of the country are worse" : ""),
      pts: ca[0] >= 2 ? RULES.advice[ca[0] + 1] : ca[1] ? RULES.advice[2] : 0,
      whole: ca[0] >= 2 ? RULES.advice[ca[0] + 1] : 0,
      unclear: ca[0] < 2 && !!ca[1],
      changed: Date.parse(ca[2]),
      url: ca[3],
      old: stale(travel.ca) && travel.ca.made,
    });
  return out;
}
/** Points for one country: the average of the governments whose lists are up to date. */
export function average(list) {
  const l = list.filter(w => !w.old);
  return l.length ? l.reduce((n, w) => n + w.pts, 0) / l.length : 0;
}
export const allWarned = d => [
  ...new Set([
    ...Object.keys(d.advice || {}),
    ...Object.keys(d.travel?.us?.list || {}),
    ...Object.keys(d.travel?.ca?.list || {}),
  ]),
];
/** How strongly a country is warned about, from 0 to 3, for shading. */
export const shade = pts => (pts >= 8.5 ? 3 : pts >= 5 ? 2 : pts >= 1.3 ? 1 : 0);
