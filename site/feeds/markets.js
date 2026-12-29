// Prediction markets on dangerous events, from Polymarket.
import { findPlace, countryByName, mentions } from "../core/geo.js";
import { getJSON } from "./http.js";

/* ---------- Prediction markets, from Polymarket ---------- */
const WORSE =
  /\b(invade|invasion|military action|strikes?|clash|war\b|blockades|airspace closed|effectively closed|regime falls?|captures?|mobiliz\w+|downs|attacks?|coup|martial law|detonat\w+|nuclear (test|weapon)|earthquakes?|pandemic|hurricane|landfall|ebola|public health emergency)\b/i;
const BETTER = /\b(cease-?fire|truce|peace|deal|diplomatic meeting|prisoner exchange|end of .*blockade|reopens?)\b/i;
const CHAFF =
  /\b(winner|election|nominee|custody|out as|out before|out by|leader (end|change)|leadership change|return to|how many different|secretary|president of|all time high|temperature|abraham accords)\b/i;
/** The government a question says would act, as in "Will China invade Taiwan". */
const actorOf = t => {
  const w = t.search(WORSE);
  const m = mentions(t).filter(m => m.i < w);
  return m.length ? m.at(-1).cc : null;
};
/** One market per question: the most traded date or option that is still open, leaning towards ones with time left to run. */
export function pickMarkets(events, now = Date.now()) {
  const out = [];
  for (const e of events) {
    if (CHAFF.test(e.title)) continue;
    const better = BETTER.test(e.title);
    const worse = !better && WORSE.test(e.title);
    if (!better && !worse) continue;
    const open = (e.markets || [])
      .flatMap(m => {
        try {
          const o = JSON.parse(m.outcomes);
          const p = +JSON.parse(m.outcomePrices)[0];
          const end = Date.parse(m.endDate || e.endDate);
          return o[0] === "Yes" && !m.closed && m.active && end > now && p > 0.002 && p < 0.998 ? [{ m, p, end }] : [];
        } catch {
          return [];
        }
      })
      .map(o => ({ ...o, w: ((o.m.volume24hr || 0) + 1) * (o.end - now > 10 * 864e5 ? 5 : 1) }))
      .sort((a, b) => b.w - a.w); // a date that's days away says little
    if (!open.length) continue;
    const { m, p, end } = open[0];
    const title = (m.question || e.title).replace(/\s+/g, " ").trim();
    const war = !/earthquake|pandemic|hurricane|landfall|ebola|health/i.test(e.title);
    let ccs = [];
    if (war && !/\b(EU|NATO) (country|member)/.test(title)) {
      const pair = title.match(/^(?:Will )?(\p{Lu}[\p{L}.]+) x (\p{Lu}[\p{L}]+)/u);
      const one = findPlace(title, { avoid: "US", strict: true }) || findPlace(title, { avoid: "US" });
      ccs = pair ? [pair[1], pair[2]].map(n => countryByName(n)?.cc).filter(c => c && c !== "US") : one ? [one.cc] : [];
    }
    const topic = ccs.length
      ? [...ccs].sort().join() + (e.title.match(better ? BETTER : WORSE)?.[0] || "").toLowerCase()
      : e.id;
    out.push({
      topic,
      actor: better ? null : actorOf(title),
      weight: (+e.volume24hr || 0) * (end - now > 10 * 864e5 ? 5 : 1),
      id: "pm:" + e.id,
      title,
      p,
      day: +m.oneDayPriceChange || 0,
      week: +m.oneWeekPriceChange || 0,
      vol: +e.volume24hr || 0,
      end,
      dir: worse ? 1 : -1,
      holds: /continues|holds/i.test(e.title),
      ccs: war ? ccs : [],
      url: "https://polymarket.com/event/" + encodeURIComponent(e.slug),
      options: open.length,
    });
  }
  // The same question often runs as several markets with different end dates. Keep one.
  const best = new Map();
  for (const m of out) if (!best.has(m.topic) || best.get(m.topic).weight < m.weight) best.set(m.topic, m);
  return [...best.values()]
    .filter(m => m.vol >= (m.ccs.length ? 5000 : 1000))
    .sort((a, b) => b.vol - a.vol)
    .slice(0, 40);
}
export async function markets() {
  const get = (tag, n) =>
    getJSON(
      `https://gamma-api.polymarket.com/events?closed=false&active=true&tag_slug=${tag}&order=volume24hr&ascending=false&limit=${n}`,
    );
  const sets = await Promise.allSettled([
    get("geopolitics", 45),
    get("earthquakes", 4),
    get("pandemics", 6),
    get("hurricanes", 3),
  ]);
  if (sets[0].status === "rejected") throw sets[0].reason;
  const seen = new Set();
  return pickMarkets(sets.flatMap(s => s.value || []).filter(e => !seen.has(e.id) && seen.add(e.id)));
}
