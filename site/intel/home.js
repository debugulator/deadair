// What governments are reported to be doing to their own people. The same rules apply to every country, and nobody starts with a score.
import { memo } from "../core/memo.js";
import { DAY } from "../core/time.js";
import { findPlace, ctry, km } from "../core/geo.js";
import { link } from "./relations.js";
import { trust, supporters } from "./incidents.js";
import { MAX, signPoints } from "./rules.js";

const STATE =
  "(?:police|security forces|troops|the army|army|soldiers|military|national guard|paramilitar\\w+|riot police|federal agents|authorities|government forces|junta)";
const CRITIC =
  "(?:opposition|activists?|protest(?:er|or)s?|demonstrators?|dissidents?|critics?|union leaders?|student leaders?|human rights (?:lawyers?|defenders?|groups?)|political prisoners?)";
/** Five kinds of warning sign, roughly in the order they tend to appear. */
export const SIGNS = {
  powers: {
    name: "Emergency powers",
    what: "Martial law, curfews, or a suspended parliament or election",
    re: /\b(martial law|state of emergency|curfews?|emergency (?:powers|rule|decree)|suspend(?:s|ed)? (?:the )?(?:constitution|parliament|elections?)|dissolv(?:es|ed) (?:the )?parliament|(?:postpon|cancel|annul)\w* (?:the )?(?:\w+ )?elections?)\b/i,
  },
  silence: {
    name: "Silencing",
    what: "Internet shutdowns, blocked apps, or journalists jailed",
    re: new RegExp(
      `\\b(internet (?:shutdown|blackout|restrictions?|cut)|(?:block|ban|restrict|suspend|shut(?:s|ting)? down|throttl)\\w* (?:access to )?(?:the )?(?:internet|social media|whatsapp|telegram|signal|tiktok|facebook|youtube|broadcasters?|newspapers?|news (?:outlets?|sites?|websites?)|tv (?:channel|station))|journalists?\\b.{0,50}\\b(?:arrested|detained|jailed|sentenced|imprisoned|expelled)|(?:arrest|detain|jail|sentenc|imprison|raid)\\w*\\b.{0,40}\\b(?:journalists?|reporters?|newsrooms?)|(?:clos|ban|expel|shut)\\w*\\b.{0,30}\\b(?:al jazeera|bbc|reuters|broadcaster|news (?:agency|bureau)|media (?:outlets?|offices?)|newsroom))\\b`,
      "i",
    ),
  },
  jail: {
    name: "Jailing opponents",
    what: "Arrests or trials of opposition, activists or protesters",
    re: new RegExp(
      `\\b(${CRITIC}\\b.{0,60}\\b(?:arrested|detained|jailed|sentenced|imprisoned|charged|disappeared|executed)|(?:arrest|detain|jail|sentenc|imprison|execut)\\w*\\b.{0,50}\\b${CRITIC}|(?:opposition|alliance|party|former) (?:\\w+ ){0,6}leader\\b.{0,90}\\b(?:arrest|arrested|detained|jailed|charged)|mass arrests?)\\b`,
      "i",
    ),
  },
  force: {
    name: "Force on the streets",
    what: "Police or troops used against the public",
    re: new RegExp(
      `\\b(${STATE}\\b.{0,60}\\b(?:open(?:s|ed)? fire|fir(?:e|es|ed|ing) (?:on|at|into)|shoot|shot|kill(?:s|ed)?|beat|tear gas|violently|dispers\\w+)\\b.{0,60}\\b(?:protest\\w*|demonstrat\\w*|crowds?|civilians|students|marchers|rally|residents)|(?:protest(?:er|or)s?|demonstrators?|marchers|students)\\b.{0,50}\\b(?:killed|shot|shot dead|wounded|beaten)\\b.{0,40}\\b(?:by|when|after|as) (?:the )?${STATE}|crackdown (?:on|against)|deploy\\w* (?:the )?(?:troops|army|soldiers|military|national guard|marines)\\b.{0,30}\\b(?:to|in|into|against|on) |clash\\w*\\b.{0,30}\\b(?:between )?(?:protesters|demonstrators) and ${STATE}|clash\\w*\\b.{0,20}\\bwith (?:riot )?police)\\b`,
      "i",
    ),
  },
  grip: {
    name: "Tightening grip on power",
    what: "Coups, purges, banned parties, or term limits removed",
    re: /\b((?:military )?coup(?! d'état anniversary)|junta (?:seizes|extends|takes)|purges?|(?:scrap|remov|abolish|extend)\w* (?:presidential )?term limits?|ban(?:s|ned)? (?:the )?(?:\w+ ){0,3}(?:opposition|party|parties)|(?:opposition|party)\b.{0,20}\bbanned|(?:invalidat|disqualif|exclud|barr(?:s|ed)|block)\w*\b.{0,90}\b(?:candidate|candidacy|nomination|from (?:running|the (?:ballot|race|election)))|suspend\w* \d+ (?:senators|lawmakers|mps|opposition))\b/i,
  },
};
// A storm emergency isn't a power grab, and an army fighting armed groups isn't a crackdown.
const NATURE =
  /\b(storms?|floods?|flooding|wildfires?|bushfires?|fires?|earthquakes?|hurricanes?|typhoons?|cyclones?|blizzards?|snow|droughts?|heat ?waves?|landslides?|outbreaks?|ebola|cholera|cyber ?security|cyber[- ]?attacks?|hack(?:ed|ers?|ing)|ransomware|power (?:outage|cut)s?)\b/i;
const ARMED =
  /\b(militants?|insurgents?|jihadists?|gunmen|terrorists?|rebels?|cartel|gang|hostages?|militias?|hezbollah|hamas|islamic state|boko haram|al[- ]shabaab)\b/i;
const PAST = /\b(anniversary|decades? ago|in (19|200|201)\d|years after|commemorat\w+|film|documentary|book)\b/i;
const MINORS = /\b(under[- ]?1\d|younger than|aged? 1\d|children|minors|teenagers|age verification)\b/i;
const ENDS = /\b(lifts?|lifted|ends?|ended|reverses?|revok(?:es|ed)|releas(?:es|ed)|pardons?|acquit\w*)\b/i;

/** Which warning sign a report describes, if any. */
export const sign = memo(text => {
  if (PAST.test(text)) return null;
  for (const k of ["force", "jail", "silence", "grip", "powers"])
    if (SIGNS[k].re.test(text)) {
      if (
        (k === "powers" && NATURE.test(text)) ||
        (k === "force" && ARMED.test(text)) ||
        (k === "silence" && MINORS.test(text)) ||
        ((k === "powers" || k === "silence") && ENDS.test(text))
      )
        continue;
      return k;
    }
  return null;
});

/** Every report that describes a warning sign, as {k: which, r: report, p: place, again: true if it repeats an event already in the list}. Reports of one country acting against another don't count. */
export function warnings(reports, now = Date.now(), days = 14, trend = false) {
  const seen = new Set();
  const out = [];
  for (const r of reports) {
    if (r.talk || r.time > now || now - r.time > days * DAY || (trend && r.live) || seen.has(r.text)) continue;
    const k = sign(r.text);
    if (!k) continue;
    seen.add(r.text);
    const p = r.place || findPlace(r.text);
    if (!p?.cc || !ctry.has(p.cc)) continue;
    const l = link(r.text, p);
    if (l && l.from !== "c:" + p.cc && l.to === "c:" + p.cc) continue;
    const again = out.some(
      o =>
        o.k === k &&
        o.p.cc === p.cc &&
        !(o.r.via && r.via) &&
        Math.abs(o.r.time - r.time) < 3 * DAY &&
        (o.p.rough || p.rough || km(o.p, p) < 60),
    );
    out.push({ k, r, p, again });
  }
  return out;
}
/** Warning signs per country over the past two weeks. lasting holds policies already in force, as {cc, k, item, weight}, which stay until reversed. */
export function pressure(reports, quiet = [], now = Date.now(), days = 14, trend = false, lasting = []) {
  const by = new Map();
  const get = cc =>
    by.get(cc) ||
    by.set(cc, { cc, name: ctry.get(cc).name, signs: {}, n: 0, last: 0, lasting: 0, weight: {}, support: {} }).get(cc);
  const put = (c, k, item, w = 1) => {
    (c.signs[k] ??= []).push(item);
    c.weight[k] = (c.weight[k] || 0) + w;
  };
  for (const { k, r, p, again } of warnings(reports, now, days, trend)) {
    const c = get(p.cc);
    put(c, k, r, again ? 0 : 1);
    c.n++;
    c.support[k] = supporters(c.signs[k]).length;
    c.last = Math.max(c.last, r.time);
  }
  for (const { cc, k, item, weight } of lasting)
    if (item.time <= now) {
      const c = get(cc);
      put(c, k, item, weight);
      c.support[k] = 3;
      c.lasting++;
    }
  for (const q of quiet)
    for (const s of q.signals || [])
      if (s.whole && !s.weak && !q.known && q.since <= now && ctry.has(q.cc)) {
        const c = get(q.cc);
        put(c, "silence", {
          text: `Nationwide internet drop: ${s.says}`,
          url: s.url,
          outlet: "IODA",
          time: s.since,
          unsure: true,
        });
        c.support.silence = 3;
        c.last = Math.max(c.last, s.since);
      }
  return [...by.values()]
    .map(c => {
      const kinds = Object.keys(SIGNS).filter(k => c.signs[k]);
      return {
        ...c,
        kinds,
        level: Math.min(3, kinds.length),
        points: Math.min(
          MAX.home,
          Math.round(kinds.reduce((t, k) => t + signPoints(c.weight[k]) * trust({ support: c.support[k] }), 0)),
        ),
      };
    })
    .sort((a, b) => b.kinds.length - a.kinds.length || b.n - a.n || b.last - a.last);
}
