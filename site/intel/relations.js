// Who is acting against whom, read from conflict reports. Simple grammar rules, so every link can be traced to its sentences.
import { memo } from "../core/memo.js";
import { mentions, ctry } from "../core/geo.js";
import { plain } from "../core/happened.js";

// Armed groups that aren't governments: name | pattern | country they're based in | longitude | latitude
const GROUPS = `Houthis|houthis?|YE|44|15.6
Hezbollah|hezbollah|LB|35.6|33.5
Hamas|hamas|PS|34.4|31.4
Islamic State|islamic state|isis|isil|SY|40|35
al-Shabaab|al[- ]shabaab|SO|44|2.5
JNIM|jnim|ML|-2|15
Boko Haram|boko haram|NG|13|11.8
Rapid Support Forces|rapid support forces|rsf|SD|25|13
M23|m23|CD|29|-1.4
Taliban|taliban|AF|66|34
Fano|fano|ET|38|11.6
Hamas-allied groups|islamic jihad|PS|34.5|31.6`
  .split("\n")
  .map(l => {
    const p = l.split("|");
    return {
      id: "g:" + p[0],
      name: p[0],
      re: new RegExp(`\\b(?:${p.slice(1, -3).join("|")})\\b`, "gi"),
      cc: p.at(-3),
      lon: +p.at(-2),
      lat: +p.at(-1),
      group: true,
    };
  });
export const actor = id =>
  id.startsWith("g:")
    ? GROUPS.find(g => g.id === id)
    : (c => c && { id, name: c.name, cc: c.cc, lon: c.lon, lat: c.lat })(ctry.get(id.slice(2)));

export const LINK_WORDS = {
  attack: "attacks on",
  clash: "clashes with",
  diplomatic: "diplomatic action against",
  incident: "airspace or border incident with",
};

const HOSTILE =
  /\b(attack(s|ed|ing)?|air ?strikes?|strikes?|struck|striking|bomb(s|ed|ing|ings|ardment)?|missiles?|drones?|rockets?|shell(s|ed|ing)|invad(e|es|ed|ing)|invasion|fires?|fired|launch(es|ed)?|raids?|kills?|killed|killing|hits?|blockades?|military action|captures?|captured|seizes?|seized|offensive|sabotaged?|artillery)\b/i;
const DEFEND = /\b(intercept(s|ed)?|shoots? down|shot down|downs|downed|repels?|repelled)\b/i;
const CLASH = /\b(clash(es|ed)?|fighting|battles?|skirmish(es)?|exchange of fire|border war)\b/i;
const DIPLO =
  /\b(sever(s|ed)?|cut(s|ting)?|break(s|ing)?|suspend(s|ed)?) (off )?(its |their )?(diplomatic|ties|relations)|\b(expel(s|led)?|sanction(s|ed)?|condemn(s|ed)?|recall(s|ed)? (its|their|the) ambassador|ultimatum|threaten(s|ed)?|closes? (its|their) embassy)\b/i;

const KILLS = /\b(kill\w*|dead|deaths?|casualt\w+)\b/i;
const STRAY =
  /\b(unintentional\w*|accidental\w*|strayed|malfunction\w*|(?:violat\w+|enter(?:s|ed|ing)|cross(?:es|ed|ing)(?: into)?|breach\w*|incursions? into)\b[^.]{0,40}\b(?:airspace|border|territorial waters)|crossed into)\b/i;
const ASKS = /\?\s*$|^(did|does|do|is|are|was|why|how|what|who|could|will)\b|\btimeline\b/i;
const MANY =
  /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|dozens|hundreds|several|swarm|wave|barrage)\b.{0,30}\b(drones|missiles|rockets)\b/i;
/** True when the report passes on an accusation or claim rather than stating something as fact. */
export const claimed = t =>
  /\b(accus\w+|alleg\w+|blam(?:es|ed)|denie[sd]|claims?(?!\s+(?:\S+\s+){1,4}lives)|claimed(?!\s+(?:\S+\s+){1,4}lives))\b/i.test(
    t,
  );
// Weapons changing hands, or being bought, held or found, aren't an attack.
const SUPPLY =
  /\b(deliver\w*|suppl(?:y|ies|ied|ying)|s(?:ells?|old)|b(?:uys?|ought)|purchas\w+|ships? (?:arms|weapons)|donat\w+|transfer\w*|alleged \w+ (?:drones|missiles))\b/i;
// "could use them to attack", "weighs a strike": nothing has been done yet.
const UNDONE =
  /\b(could|would|might|may|can|weigh(?:s|ing)?|consider(?:s|ing)?|plan(?:s|ning)?|prepar\w+|threaten\w*|warns?|vows?|if|urges?|never|deny|denies|denied)\b(?:\s+[\w'’"“‘-]+){0,5}\s*['"“‘]?$|\bto\s*['"“‘]?$/i;
// Words that show the country before the violence isn't the one doing it: "claims over Taiwan and attack on Cuba".
// The same goes for "Pakistani nationals are killed" and "Israeli media describe a bombing".
const APART =
  /\b(and|in an?|by an?|during an?|after|over|from|are|is|was|were|been|nationals?|citizens?|tourists?|workers?|media|press|newspapers?|officials? sa\w+|ambassador|embassy)\b/i;
// "Drone attack near Ethiopia border kills one", "sites in Ethiopia also struck": where it happened, not who did it.
const AT = /\b(?:in|near|inside|across|around) (?:the )?(?:\w+ern )?$/i;
/** One sentence to at most one link: {from, to, type}, or null when it isn't clear. */
export const link = memo(
  (raw, place) => {
    const text = plain(raw);
    if (ASKS.test(text)) return null;
    const m = mentions(text)
      .filter(
        x =>
          !/^(?: \w+)?[-–](?:flagged|registered|owned)\b/i.test(text.slice(x.e)) &&
          !/\b(?:bound for|heading (?:to|for)|headed (?:to|for)|destined for|en route to) (?:the )?$/i.test(
            text.slice(0, x.i),
          ),
      )
      .map(x => ({ id: "c:" + x.cc, i: x.i, e: x.e, spot: !x.demonym && AT.test(text.slice(0, x.i)) }));
    for (const g of GROUPS)
      for (const x of text.matchAll(g.re)) {
        const i = x.index;
        const e = i + x[0].length;
        for (let k = m.length - 1; k >= 0; k--) if (m[k].i < e && m[k].e > i) m.splice(k, 1);
        if (!/^[- ]controlled/i.test(text.slice(e))) m.push({ id: g.id, i, e });
      }
    m.sort((a, b) => a.i - b.i);
    if (!m.length) return null;
    const other = (a, list) => list.find(x => x.id !== a.id);
    const out = (a, b, type) => (a && b && a.id !== b.id ? { from: a.id, to: b.id, type } : null);
    if (CLASH.test(text))
      for (let k = 0; k + 1 < m.length; k++)
        if (/\bbetween (the |forces from |troops from )?$/i.test(text.slice(0, m[k].i))) {
          const b = other(m[k], m.slice(k + 1));
          return out(m[k], b, "clash");
        }
    const d = DIPLO.exec(text);
    if (d) {
      const a = m.filter(x => x.e <= d.index).at(-1);
      const b =
        a &&
        other(
          a,
          m.filter(x => x.i >= d.index),
        );
      if (a && b) return out(a, b, "diplomatic");
    }
    const by = m.find(x =>
      /\b(fired|launched|carried out|attacks?|attacked|killed|struck|strikes?|hit|shelled|bombed|claimed)\b[^.]{0,40}\bby (the )?$|\b(fired|launched) from (the )?$/i.test(
        text.slice(0, x.i),
      ),
    );
    if (by) return out(by, other(by, m), "attack");
    if (STRAY.test(text) && !KILLS.test(text)) {
      const a = m[0];
      const b = a && other(a, m);
      return out(a, b, "incident");
    }
    const s = DEFEND.exec(text);
    if (s) {
      const a = m.filter(x => x.e <= s.index).at(-1);
      const b =
        a &&
        other(
          a,
          m.filter(x => x.i >= s.index),
        );
      return b ? (MANY.test(text) ? out(b, a, "attack") : out(b, a, "incident")) : null;
    }
    if (SUPPLY.test(text) && !KILLS.test(text)) return null;
    // The attacker is named just before a violent word: "Russian drone", "Ukraine strikes", "US military action".
    for (const h of text.matchAll(new RegExp(HOSTILE.source, "gi"))) {
      const a = m
        .filter(x => !x.spot && x.e <= h.index && h.index - x.e < 32 && !/[.;:,]/.test(text.slice(x.e, h.index)))
        .at(-1);
      if (!a || APART.test(text.slice(a.e, h.index)) || UNDONE.test(text.slice(0, h.index))) continue;
      const b =
        other(
          a,
          m.filter(x => x.i >= h.index && !/\bfrom (the )?$/i.test(text.slice(0, x.i))),
        ) ||
        (place?.cc && { id: "c:" + place.cc });
      if (b) return out(a, b, "attack");
    }
    return null;
  },
  (text, place) => (place?.cc || "") + "|" + text,
);

/** All links in a set of reports, most active first. n counts distinct events, using eventOf to tell which event a report is about. */
export function links(reports, now = Date.now(), days = 7, eventOf = r => r.text) {
  const seen = new Set();
  const map = new Map();
  for (const r of reports) {
    if (
      r.talk ||
      !(r.kind === "conflict" || r.kind === "incident" || ((!r.kind || r.kind === "civic") && DIPLO.test(r.text))) ||
      r.time > now ||
      now - r.time > days * 864e5 ||
      seen.has(r.text)
    )
      continue;
    seen.add(r.text);
    const l = link(r.text, r.place);
    if (!l || (r.aside && l.type !== "diplomatic") || !actor(l.from) || !actor(l.to)) continue;
    const k =
      l.type === "clash" || l.type === "incident"
        ? [l.from, l.to].sort().join("~") + ":" + l.type
        : `${l.from}>${l.to}:${l.type}`;
    const e = map.get(k) || map.set(k, { id: k, ...l, items: [] }).get(k);
    e.items.push(r);
    e.last = Math.max(e.last || 0, r.time);
  }
  return [...map.values()]
    .map(e => ({ ...e, n: new Set(e.items.map(eventOf)).size, claims: e.items.filter(i => claimed(i.text)).length }))
    .sort((a, b) => b.n - a.n || b.last - a.last);
}

/** What each government is reported to be doing beyond its own borders, plus what markets expect of it. */
export function activity(all, markets) {
  const by = new Map();
  const get = id =>
    by.get(id) ||
    by.set(id, { id, cc: id.slice(2), out: 0, in: 0, diplomatic: 0, targets: new Set(), odds: [] }).get(id);
  for (const l of all)
    for (const [me, you] of l.type === "clash"
      ? [
          [l.from, l.to],
          [l.to, l.from],
        ]
      : [[l.from, l.to]]) {
      if (me.startsWith("c:")) {
        const a = get(me);
        if (l.type === "diplomatic") a.diplomatic += l.n;
        else if (l.type === "incident") a.incidents = (a.incidents || 0) + l.n;
        else {
          a.out += l.n;
          a.targets.add(you);
        }
      }
      if (you.startsWith("c:") && l.type === "attack") get(you).in += l.n;
    }
  for (const m of markets) if (m.actor && m.dir > 0) get("c:" + m.actor).odds.push(m);
  return [...by.values()]
    .filter(a => ctry.has(a.cc))
    .map(a => ({ ...a, name: ctry.get(a.cc).name, targets: [...a.targets] }))
    .sort((a, b) => b.out - a.out || b.odds.length - a.odds.length || b.in - a.in);
}
