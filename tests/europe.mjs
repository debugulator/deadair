// Checks that each European government's warnings are read properly, and that everyday ones, tests and all-clears are left out.
import assert from "node:assert";
import fs from "node:fs";
import { european } from "./samples.mjs";

const site = new URL("../site/", import.meta.url);
let quiet = false;
globalThis.fetch = async u =>
  String(u).startsWith("http")
    ? new Response(JSON.stringify(european(String(u), quiet)))
    : Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
await (await import("../site/core/geo.js")).loadGeo();
const { EUROPE, bulletin } = await import("../site/feeds/europe.js");
const { mergeEvents } = await import("../site/intel/merge.js");
const { rate } = await import("../site/intel/analysis.js");
const { ccAt } = await import("../site/core/geo.js");

const want = {
  nl: ["1 Fire with smoke in Gorredijk, sent to phones nearby"],
  de: ["2 Severe wind warning", "3 Extreme heavy rain warning"],
  gb: ["2 Flood warning: 1 area"],
  se: ["2 Orange warning: wind", "2 Emergency announcement to the public (VMA)"],
  no: ["3 Red extreme rain warning", "3 Red flood warning", "2 High avalanche danger"],
  ie: ["2 Orange wind warning"],
  at: ["3 Red snow warning"],
  pt: ["2 Orange coastal waves warning"],
  pl: ["3 Red wind warning"],
  it: ["3 Red river flood warning"],
};
const all = [];
for (const f of EUROPE) {
  const got = await f.run();
  assert.deepEqual(
    got.map(e => `${e.sev} ${e.title}`),
    want[f.id],
    f.name,
  );
  for (const e of got) {
    assert.ok(Number.isFinite(e.lon) && Number.isFinite(e.lat), "has a spot: " + e.title);
    assert.ok(e.time > 0 && e.time <= Date.now(), "isn't in the future: " + e.title);
    assert.ok(e.cc && e.src && e.place && e.url.startsWith("https://"), e.title);
    if (!e.rough)
      assert.ok([e.cc, null, undefined].includes(ccAt(e.lon, e.lat)), `${e.title}, ${e.place} is in ${e.cc}`);
  }
  all.push(...got);
}
assert.equal(new Set(all.map(e => e.id)).size, all.length, "every warning has its own id");
assert.equal(mergeEvents([all]).length, all.length);
{
  const r = rate({ events: mergeEvents([all]), quiet: [], wars: {}, markets: [], reports: { wiki: [], news: [] } });
  assert.ok(r.find(c => c.cc === "AT").score < 15, "a red snow warning alone doesn't put a country on watch");
}

quiet = true;
for (const f of EUROPE) assert.deepEqual(await f.run(), [], f.name + " on a quiet day");

assert.deepEqual(
  bulletin(
    "<p>Oggi:<br/><b>MODERATA CRITICITA' PER RISCHIO IDROGEOLOGICO / ALLERTA ARANCIONE:</b><br /><b>Liguria</b>: Bacini Liguri<br /><b>Toscana</b>: Lunigiana</p>",
  ).map(x => `${x.region}: ${x.what} ${x.sev}`),
  ["Liguria: flash flood and landslide 2", "Toscana: flash flood and landslide 2"],
);
console.log("All European checks passed");
