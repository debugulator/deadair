// Quick checks on the parts most likely to go wrong: reading headlines and explaining quiet spots.
// Run: node scripts/test.mjs
import assert from "node:assert"; import fs from "node:fs";
const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL(u, site))) });
globalThis.localStorage = { getItem: () => null, setItem() {} };
const geo = await import(new URL("geo.js", site)), src = await import(new URL("sources.js", site)), net = await import(new URL("network.js", site));
await geo.loadGeo();

for (const [text, kind, place, dead] of [
  ["The United States launches an attack on Havana Harbor in Havana, Cuba, triggering concern", "conflict", "Havana, Cuba", 0],
  ["Trump hints at possible further US attacks on Cuba", "conflict", "Cuba", 0],
  ["Israeli airstrike kills 14 in southern Lebanon", "conflict", "Lebanon", 14],
  ["Russia launches 200 drones at Ukraine overnight, killing 6 in Kharkiv", "conflict", "Kharkiv, Ukraine", 6],
  ["Ukraine strikes Russian oil refinery in Ryazan", "conflict", "Ryazan, Russia", 0],
  ["Earthquake of magnitude 6.8 shakes northern Japan", "disaster", "Japan", 0],
  ["Internet blackout reported across Iran, NetBlocks says", "outage", "Iran", 0],
  ["At least 40 dead after bus crash in Mexico", "incident", "Mexico", 40],
  ["South Korean exports likely grew 87.9% in December", null],
  ["Workers strike at Boeing plant", null],
]) {
  const r = src.report({ text, live: true }); assert.equal(r.kind, kind, text);
  if (kind) { assert.equal(r.place?.name, place, text); assert.equal(r.deaths, dead, text); }
}

// Real headlines that were once put in the wrong place, or treated as attacks when they were reactions.
for (const [text, place, talk] of [
  ["Drone attack kills Indian seafarer on Antigua and Barbuda-flagged vessel", null, false],
  ["3 killed after Russian drone strikes entrance to shelter in Shostka, officials say", null, false],
  ["President Trump told Fox News that American F-35 fighter jets had dropped 32 bombs", null, false],
  ["Major airlines halt flights to Cuba after US air strikes", "Cuba", false],
  ["Cuban Americans in Miami hail Trump and celebrate US strikes on the island", null, true],
  ["Why did President Trump order military strikes against Cuba?", "Cuba", true],
  ["Eight people are killed in Russian drone strikes in Kyiv and Barvinkove", "Kyiv, Ukraine", false],
  ["Yemen's government says it has bombed Houthi positions in Taiz, Lahij and Marib", "Taiz, Yemen", false],
]) { const r = src.report({ text, live: true }); assert.equal(r.place?.name ?? null, place, text); assert.equal(!!r.talk, talk, text); }

const now = Date.now(), h = 36e5, ve = { cc: "VE", lon: -66, lat: 7 };
const drop = { id: "a", name: "Venezuela", ...ve, drop: .3, whole: true, since: now - 2 * h, says: "" }, pop = { id: "cf:CCS", name: "Caracas", code: "CCS", lon: -66.9, lat: 10.5, state: "down", since: now - h };
const cut = { cat: "outage", sev: 2, title: "Power outage hits Caracas", cc: "VE", lon: -66.9, lat: 10.5, time: now - h };
let q = net.quietSpots({ drops: [drop], pops: [pop] }, [], [cut]);
assert.equal(q.length, 1); assert.equal(q[0].signals.length, 2); assert.equal(q[0].causes[0].e.title, cut.title);
q = net.quietSpots({ drops: [drop] }, [{ cat: "quake", mag: 4.8, sev: 1, lon: -66, lat: 7, time: now - 3 * h }]);
assert.equal(q[0].causes.length, 0, "a small earthquake shouldn't be offered as a reason");
const near = title => net.quietSpots({ pops: [pop] }, [{ cat: "incident", sev: 1, title, lon: -66.9, lat: 10.5, time: now - 3 * h }])[0].causes.length;
assert.equal(near("Four killed as jet crashes near airport"), 0); assert.equal(near("Explosion at power substation"), 1);

// Prediction markets: only ones about danger, one per question, tied to the country at risk.
const an = await import(new URL("analysis.js", site)), end = new Date(now + 40 * 24 * h).toISOString();
const mk = (question, p, volume24hr, x = {}) => ({ question, outcomes: '["Yes","No"]', outcomePrices: JSON.stringify([String(p), String(1 - p)]), volume24hr, active: true, closed: false, endDate: end, oneDayPriceChange: .05, ...x });
const ev = (title, vol, ...markets) => ({ id: title, slug: "s", title, volume24hr: vol, endDate: end, markets });
const ms = src.pickMarkets([
  ev("Will the U.S. invade Cuba in 2026?", 2e6, mk("Will the U.S. invade Cuba in 2026?", .0355, 2e6)),
  ev("Will China invade Taiwan by end of 2026?", 4e5, mk("Will China invade Taiwan by end of 2026?", .02, 4e5)),
  ev("Will China invade Taiwan by June 30, 2027?", 3e4, mk("Will China invade Taiwan by June 30, 2027?", .05, 3e4)),
  ev("Cuban airspace closed by...?", 5e4, mk("Cuban airspace closed by December 31?", .08, 3e4, { endDate: new Date(now + 48 * h).toISOString() }), mk("Cuban airspace closed by March 31?", .3, 1e4)),
  ev("Israel military action against Lebanon on...?", 7e5, mk("Israel military action against Lebanon on December 29?", .9, 5e5), mk("Israel military action against Lebanon on December 30?", .8, 1e5)),
  ev("Russia x Ukraine Ceasefire by...?", 5e4, mk("Russia x Ukraine ceasefire by June 30, 2027?", .2, 5e4)),
  ev("Israel x Iran ceasefire continues through...?", 2e5, mk("Israel x Iran ceasefire continues through January 31?", .7, 2e5)),
  ev("Russia military action against EU country by...?", 9e4, mk("Russia military action against EU country by March 31?", .04, 9e4)),
  ev("Cuba leader Miguel Diaz-Canel in US custody by...?", 7e5, mk("x", .1, 7e5)), ev("French Presidential Election Winner", 7e5, mk("x", .1, 7e5)),
], now);
assert.deepEqual(ms.map(m => [m.ccs.join("+"), m.dir]), [["CU", 1], ["LB", 1], ["TW", 1], ["IL+IR", -1], ["", 1], ["CU", 1], ["RU+UA", -1]]);
assert.equal(ms[5].title, "Cuban airspace closed by March 31?", "prefer a date with time left");
assert.equal(an.rate({ events: [{ id: "w", cat: "weather", sev: 3, src: "US National Weather Service", cc: "US", title: "Blizzard Warning", time: now - h }], quiet: [], wars: {}, markets: [] }, now)[0].change, 0, "a new warning isn't a trend");
assert.equal(ms[1].title, "Israel military action against Lebanon on December 29?");

// Ratings: explainable, capped, and a new attack shows up as a rise.
const rep = (cc, place, deaths, ago, n = 1) => ({ id: cc + ago, cat: "conflict", cc, place, sev: 1, time: now - ago * h, items: Array.from({ length: n }, (_, i) => ({ text: place + i, deaths, time: now - ago * h })) });
const rs = an.rate({ events: [rep("CU", "Havana, Cuba", 4, 5, 6), rep("UA", "Kyiv, Ukraine", 8, 30, 6), { id: "eq", cat: "quake", mag: 3.6, sev: 1, src: "USGS", cc: "JP", time: now }], quiet: [], wars: { UA: { tier: 1 } }, markets: ms }, now), by = Object.fromEntries(rs.map(r => [r.cc, r]));
assert.ok(by.CU.change >= 15 && by.CU.score < 60, "Cuba " + JSON.stringify([by.CU.change, by.CU.score])); assert.ok(by.UA.score > by.CU.score); assert.ok(!by.JP, "a small quake isn't a risk"); assert.ok(!by.US);
for (const r of rs) { assert.ok(r.score <= 100); assert.equal(r.score, r.parts.reduce((n, p) => n + p.pts, 0)); assert.ok(r.parts.every(p => p.why.length)); }
assert.ok(an.brief({ ratings: rs, events: [], quiet: [], markets: ms }, now)[0].text.startsWith("Cuba is rising fastest"));
assert.ok(!an.brief({ ratings: [{ ...by.UA, change: 20 }], events: [], quiet: [], markets: [] }, now)[0].text.includes("At war"), "a long-running war isn't why today changed");

const pp = (d, text = "Pentagon pizza tracker") => ({ indexedAt: new Date(now - d * 24 * h).toISOString(), record: { text } });
const pz = src.pizzaCount([pp(.1), pp(.2), pp(.3), pp(.4), pp(2.5), pp(.5, "nice pizza")], Array.from({ length: 40 }, (_, i) => pp(15 + i)), now);
assert.equal(pz.today, 4); assert.equal(pz.perDay[11], 1); assert.equal(pz.level, 1); assert.ok(pz.usual > .9 && pz.usual < 1.1);

// The outage server drops requests at random. A failed lookup must never lose the whole feed.
const files = globalThis.fetch, s = Math.floor(now / 1000), calls = {};
const alert = (type, code, name, value) => ({ entity: { type, code, name }, datasource: "ping-slash24", time: s - 7200, level: "critical", value, historyValue: 165 });
globalThis.fetch = async u => {
  calls[u] = (calls[u] || 0) + 1;
  if (!u.includes("ioda")) return files(u);
  if (u.includes("entities/query") || calls[u] === 1) throw new TypeError("Failed to fetch");
  return { ok: true, json: async () => ({ data: u.includes("entityType=region") ? [alert("region", "4486", "Táchira", 125), alert("region", "9", "Nowhere at all", 100)] : [alert("country", "VE", "Venezuela", 100)] }) };
};
const found = (await net.ioda()).map(d => d.name).sort();
assert.deepEqual(found, ["Táchira, Venezuela", "Venezuela"]);
console.log("All checks passed");
