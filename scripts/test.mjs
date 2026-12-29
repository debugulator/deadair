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
