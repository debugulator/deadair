// Checks the warnings from national services outside Europe, and the Red Cross's emergencies.
import assert from "node:assert";
import fs from "node:fs";
import { national } from "./samples.mjs";

const site = new URL("../site/", import.meta.url);
let quiet = false;
globalThis.fetch = async u =>
  String(u).startsWith("http")
    ? new Response(JSON.stringify(national(String(u), quiet)))
    : Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
await (await import("../site/core/geo.js")).loadGeo();
const { NATIONAL } = await import("../site/feeds/national.js");
const { redCross, parseEmergencies } = await import("../site/feeds/redcross.js");
const { mergeEvents } = await import("../site/intel/merge.js");
const { listed, covered } = await import("../site/intel/near.js");
const { useAreas } = await import("../site/core/areas.js");
const { ccAt } = await import("../site/core/geo.js");

const want = {
  br: ["3 Great danger: heat", "2 Danger: thunderstorm"],
  jp: ["2 Heavy snow warning", "3 Heavy rain emergency warning"],
  hk: ["2 No. 8 Northeast Gale or Storm Signal Tropical Cyclone Warning Signal"],
  nsw: ["3 Bushfire Emergency Warning: Broad Arm"],
  vic: ["2 Bushfire Watch and Act"],
  wa: ["2 Dangerous substance warning", "3 Bushfire Emergency Warning"],
  nz: ["1 White Island: volcanic unrest, alert level 2"],
};
const all = {};
for (const f of NATIONAL) {
  const got = (all[f.id] = await f.run());
  assert.deepEqual(got.map(e => `${e.sev} ${e.title}`).sort(), [...want[f.id]].sort(), f.name);
  for (const e of got) {
    assert.ok(Number.isFinite(e.lon) && Number.isFinite(e.lat), "has a spot: " + e.title);
    assert.ok(e.time > 0 && e.time <= Date.now(), "isn't in the future: " + e.title);
    assert.ok(e.cc && e.src && e.place && e.url.startsWith("https://"), e.title);
    assert.ok([e.cc, null].includes(ccAt(e.lon, e.lat)), `${e.title} is in ${e.cc}`);
  }
}
assert.equal(all.nsw[0].time, Date.UTC(2026, 11, 30, 3, 3), "a date written day first");
assert.equal(all.wa[0].note, "There is a fire .", "markup is taken out");
assert.equal(all.jp.find(e => e.sev === 2).place, "Aomori, Akita, Japan");

/* Some warnings say exactly where they apply */
{
  useAreas(JSON.parse(fs.readFileSync(new URL("data/areas.json", site))));
  const D = { feeds: { national: all } };
  const at = (cc, lat, lon) => listed({ cc, lat, lon }, D).map(w => `${w.here ? "here" : "near"}: ${w.title}`);
  assert.deepEqual(at("BR", -7, -46), ["here: Great danger: heat", "here: Danger: thunderstorm"]);
  assert.deepEqual(at("BR", -23.5, -46.6), [], "São Paulo is far from both");
  assert.deepEqual(at("JP", 40.82, 140.75), ["here: Heavy snow warning"], "Aomori is on the list");
  assert.deepEqual(at("JP", 35.68, 139.7), [], "Tokyo isn't");
  assert.deepEqual(
    [covered("JP", D), covered("BR", D), covered("AU", D)],
    ["nearby", "nearby", ""],
    "Australia only has some states",
  );
}

/* The Red Cross */
{
  const got = await redCross();
  assert.deepEqual(
    got.map(e => `${e.sev} ${e.title} | ${e.place}`),
    [
      "2 Flooding in Kagera, 13 deaths | Kagera, Tanzania",
      "2 Flooding in Kinshasa, 20 deaths | Kinshasa, Democratic Republic of the Congo",
      "1 Storm in Paraguay | Paraguay",
    ],
    "one entry per disaster, with the highest toll given, and no plans, old news or unrest",
  );
  assert.deepEqual(got[0].facts, [
    ["Deaths", "13"],
    ["People affected", "445"],
  ]);
  assert.doesNotMatch(JSON.stringify(got), /A Person|\+255/, "staff details aren't kept");
  for (const junk of [null, {}, { results: 5 }, { results: [null, 1, {}, { name: 5 }, { name: "x", countries: [] }] }])
    assert.deepEqual(parseEmergencies(junk), []);

  const gdacs = {
    id: "g",
    src: "GDACS",
    cat: "flood",
    sev: 1,
    title: "Flood in Tanzania",
    place: "Tanzania",
    cc: "TZ",
    lat: -2,
    lon: 32,
    began: Date.now() - 6 * 864e5,
    time: Date.now(),
    ongoing: true,
    url: "https://x",
    facts: [["GDACS alert", "Green"]],
  };
  const [one, ...rest] = mergeEvents([[gdacs], got]);
  assert.equal(rest.length, 2, "the flood in Tanzania joins the agency's entry");
  assert.deepEqual([one.id, one.sev, one.also[0][0], one.facts.length], ["g", 2, "Red Cross and Red Crescent", 3]);
}

quiet = true;
for (const f of NATIONAL) assert.deepEqual(await f.run(), [], f.name + " on a quiet day");
assert.deepEqual(await redCross(), []);
console.log("All national checks passed");
