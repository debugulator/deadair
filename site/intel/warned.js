// Which states and provinces official travel warnings cover. Whole-country warnings cover all of them.
// Only the UK's names regions in a form this page can read. The US and Canada name some too, but their lists only say that parts are worse, not which.
import { norm } from "../core/geo.js";
import { areasIn } from "../core/areas.js";
import { warningsFor } from "./travel.js";
import { RULES } from "./rules.js";

const plain = s => ` ${norm(s)} `;
const LOOSE = /^(north|south|east|west|centre|center|central|est|ouest|nord|sud|lac|littoral|coast|islands?|mexico)$/;
/** Tells whether a text names a region. Longer names win, so "Baja California Sur" doesn't count as "Baja California". */
function namer(a) {
  // "North of the border" isn't Cameroon's North region, so names like that need the word region after them.
  const good = n => n.trim().length > 3 && !LOOSE.test(n.trim());
  const all = x => [x.name, ...x.also].map(plain);
  const own = all(a);
  const mine = [...own.filter(good), ...own.filter(n => LOOSE.test(n.trim())).map(n => `${n}region `)];
  const rivals = areasIn(a.cc)
    .filter(x => x !== a)
    .flatMap(all);
  return text => {
    let t = plain(text);
    for (const r of rivals) if (mine.some(m => r !== m && r.includes(m))) t = t.replaceAll(r, " | ");
    return mine.some(m => t.includes(m));
  };
}
/** The parts of a country's official travel advice that name one of its regions. */
export function adviceNaming(a, blocks) {
  const names = namer(a);
  const out = [];
  let lead = "";
  let under = false;
  let section = "";
  for (const { tag, text } of blocks) {
    if (tag === "h2") {
      section = text;
      under = false;
      lead = "";
      continue;
    }
    if (!/advises? against/i.test(section)) continue;
    if (tag === "h3" || tag === "h4") {
      under = names(text);
      lead = "";
      continue;
    }
    if (tag === "p") lead = text;
    if (under || names(text)) out.push(tag === "li" && !under && lead ? `${lead.replace(/:\s*$/, ":")} ${text}` : text);
  }
  return [...new Set(out)].slice(0, 8);
}

const EXCEPT = /\b(?:except(?:ions?)?|excluding|apart from|other than)\b/i;
const PART =
  /\b(within \d|border|areas? (?:in|of|north|south|east|west|along)|these areas|parts? of|riverine|(?:city|cities|town|towns|municipalit\w+|districts?) of|north of|south of|east of|west of|road|highway)\b/i;
const level = s => (/against all but essential travel/i.test(s) ? 3 : /against all travel/i.test(s) ? 4 : null);
/** The advice as statements: [{level, text, head, part, rest}]. head is the heading above, part means only some of the place, and rest covers everywhere not named. */
export function statements(blocks) {
  const out = [];
  let section = null; // the level a heading sets for everything below it
  let lead = null; // the sentence that a list belongs to
  let head = "";
  for (const { tag, text } of blocks) {
    if (tag === "h2") [section, lead, head] = [level(text), null, text];
    else if (tag === "h3" || tag === "h4") [lead, head] = [null, text];
    else {
      const l = level(text);
      // Only the sentence that gives the advice. The next one is often background, such as "unrest continues in parts of Manipur".
      const words =
        tag === "p" && l
          ? text
              .split(/(?<=[.!?])\s+(?=[A-Z])/)
              .filter(level)
              .join(" ")
          : text;
      const [said, but] = words.replace(/\([^)]*\)/g, " ").split(EXCEPT);
      if (tag === "p") {
        lead = l ? { level: l, text: said, open: but === undefined } : null;
        if (l)
          out.push({
            level: l,
            text: said,
            head,
            part: PART.test(said),
            rest: /\ball other (?:regions|parts|areas)\b/i.test(said),
          });
      } else if (lead ? lead.open : section)
        out.push({
          level: lead?.level || section,
          text: said,
          head: "",
          part: PART.test(said) || (!!lead && PART.test(lead.text)),
        });
    }
  }
  return out;
}
const read = new WeakMap(); // one answer per copy of a country's advice
/** The strongest UK warning for each region that its advice names: {region id: {level, part}}. */
function local(cc, blocks) {
  if (read.has(blocks)) return read.get(blocks);
  const all = statements(blocks);
  const rest = all.find(s => s.rest);
  const out = {};
  const worth = s => (s.part ? RULES.advice[s.level - 2] : RULES.advice[s.level]);
  for (const a of areasIn(cc)) {
    const names = namer(a);
    let best = null;
    let whole = false;
    for (const s of all) {
      const here = names(s.text);
      if (!here && !names(s.head)) continue;
      const x = { level: s.level, part: s.part || !here };
      whole ||= !x.part;
      if (!best || worth(x) > worth(best)) best = x;
    }
    if (rest && !whole) best = { level: rest.level, part: false };
    if (best) out[a.id] = { ...best, pts: worth(best) };
  }
  read.set(blocks, out);
  return out;
}
const SAYS = { 4: "avoid all travel", 3: "avoid all but essential travel" };
/** Every region of a country that a warning covers: [[region, [{pts, why, named}]]]. Governments that say parts are worse, without saying which, don't vote. */
export function warnedIn(cc, data, now) {
  const list = warningsFor(cc, data, now).filter(w => !w.old);
  if (!list.length) return [];
  const words = data.advice?.[cc]?.parts;
  const uk = words?.length ? local(cc, words) : {};
  return areasIn(cc).flatMap(a => {
    const votes = list.flatMap(w => {
      const own = w.by.startsWith("UK") ? uk[a.id] : null;
      if (own && own.pts >= w.whole)
        return {
          pts: own.pts,
          named: true,
          why: `${w.by}: ${SAYS[own.level]} to ${own.part ? "parts of it" : "this region"}`,
        };
      return w.unclear ? [] : { pts: w.whole, why: `${w.by}: ${w.words[0].toLowerCase()}${w.words.slice(1)}` };
    });
    const mean = votes.reduce((n, v) => n + v.pts, 0) / votes.length;
    return mean >= 0.5 ? [[a, votes.map(v => ({ ...v, pts: v.pts / votes.length }))]] : [];
  });
}
