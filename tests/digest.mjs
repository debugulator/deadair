// Checks on the daily digest: where countries belong, what counts as new or overlooked, and that a change is only blamed on what caused it.
// Run: node tests/digest.mjs
import assert from "node:assert";
import fs from "node:fs";
const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => ({
  ok: true,
  headers: { get: () => null },
  json: async () => JSON.parse(fs.readFileSync(new URL(u, site))),
});
globalThis.localStorage = { getItem: () => null, setItem() {} };
const get = f => import(new URL(f, site));
const geo = await get("core/geo.js");
await geo.loadGeo();
const dg = await get("intel/digest.js");
const an = await get("intel/analysis.js");
const { spread } = await get("ui/digest-charts.js");
const now = Date.now();
const H = 36e5;

// Every country is in one of the six parts, except Antarctica and a few ocean islands.
assert.deepEqual(
  [...geo.ctry.values()]
    .filter(c => !dg.PARTS.includes(c.part))
    .map(c => c.cc)
    .sort(),
  ["AQ", "GS", "HM", "IO", "TF"],
);
for (const [cc, part] of Object.entries({
  TR: "Middle East",
  IR: "Middle East",
  EG: "Middle East",
  YE: "Middle East",
  CY: "Europe",
  GE: "Europe",
  RU: "Europe",
  KZ: "Asia",
  TW: "Asia",
  SD: "Africa",
  CU: "Americas",
  GL: "Americas",
  FJ: "Oceania",
}))
  assert.equal(dg.partOf(cc), part, cc);
assert.equal(dg.partOf(geo.nearCc(103.8, 1.2)), "Asia", "a cloud region just off Singapore");

const event = (cc, place, deaths, hours, outlets, x = {}) => ({
  id: place + hours,
  cat: "conflict",
  cc,
  place,
  sev: 1,
  time: now - hours * H,
  items: outlets.map(outlet => ({
    text: `Gunmen kill ${deaths} people in ${place}`,
    outlet,
    deaths,
    kind: "conflict",
    time: now - hours * H,
    place: { name: place, cc },
    ...x,
  })),
});
const base = {
  events: [],
  quiet: [],
  wars: {},
  markets: [],
  stories: [],
  ratings: [],
  pops: [],
  regions: [],
  services: [],
  advice: {},
  travel: null,
};

// A rating that rose because the internet dropped isn't blamed on a live headline, which the change leaves out.
const venezuela = {
  ...base,
  events: [event("VE", "Caracas, Venezuela", 5, 2, ["Bloomberg"], { live: true })],
  quiet: ["Yaracuy", "Táchira"].map(n => ({
    id: n,
    name: n + ", Venezuela",
    cc: "VE",
    since: now - H,
    score: 1.5,
    signals: [],
    causes: [],
  })),
};
const ve = an.rate(venezuela, now)[0];
assert.ok(ve.change >= 10);
assert.ok(
  ve.parts.some(p => p.key === "conflict"),
  "the headline still counts towards the rating",
);
assert.equal(an.because(ve), "Yaracuy and Táchira went quiet online.");
assert.match(
  an.brief({ ...venezuela, ratings: [ve] }, now)[0].text,
  /^Venezuela is rising fastest, up \d+ points in a day to \d+\. Yaracuy and Táchira went quiet online\.$/,
);
// Falling: the oldest news is what counts for less.
const ng = an.rate({ ...base, events: [event("NG", "Lapai, Nigeria", 41, 40, ["AP", "Reuters", "NPR"])] }, now)[0];
assert.ok(ng.change < 0);
assert.equal(an.because(ng), "Counting for less as it gets older: Shooting or clashes in Lapai, 41 deaths.");
// Two old events share one sentence, and an odd part keeps its own.
assert.equal(
  an.because({
    change: -12,
    moves: [
      {
        part: "conflict",
        by: -6,
        items: [{ why: "Shooting or clashes in Zamfara State, 21 deaths, 3 sources", by: -6 }],
      },
      { part: "disaster", by: -4, items: [{ why: "Accident in Ogun State, 10 deaths, only AP so far", by: -4 }] },
    ],
  }),
  "Counting for less as they get older: Shooting or clashes in Zamfara State, 21 deaths, and Accident in Ogun State, 10 deaths.",
);
// The same event with a new source is more support, not a new event.
const more = event("NG", "Zamfara, Nigeria", 20, 30, ["AP"]);
more.items.push({
  ...more.items[0],
  outlet: "Reuters",
  text: "At least 20 killed in Zamfara attack",
  time: now - 3 * H,
});
assert.ok(!/^Shooting/.test(an.because({ ...an.rate({ ...base, events: [more] }, now)[0], change: 1 })));

// Overlooked: ten or more deaths in the past day, three sources at most.
const D = {
  ...base,
  events: [
    event("NG", "Zamfara, Nigeria", 18, 5, ["AP", "Al Jazeera"]),
    event("SD", "Kadugli, Sudan", 23, 5, ["A", "B", "C", "D"]),
    event("ML", "Bamako, Mali", 30, 30, ["AP"]),
    event("PK", "Quetta, Pakistan", 6, 5, ["AP"]),
  ],
};
assert.deepEqual(
  dg.overlooked(D, now).map(x => [x.e.cc, x.deaths, x.sources]),
  [["NG", 18, 2]],
);

// Stories: ordered by newsrooms, new for 12 hours, and placed in the right part of the world.
const story = (id, cc, n, first, last, x = {}) => ({
  id,
  title: `Story ${id} about something happening`,
  by: "Reuters",
  items: [],
  outlets: Array.from({ length: n }, (_, i) => "N" + i),
  first: now - first * H,
  last: now - last * H,
  place: cc && { cc, name: cc },
  heat: 1,
  ...x,
});
const S = {
  ...D,
  stories: [
    story("a", "CU", 3, 20, 1),
    story("b", "UA", 9, 3, 1),
    story("c", null, 6, 20, 9),
    story("d", "CU", 1, 2, 1),
  ],
};
assert.deepEqual(
  dg.covered(S).map(s => s.id),
  ["b", "c", "a", "d"],
);
const f = dg.flow(S, now);
assert.deepEqual(
  [f.fresh.stories, f.going].map(l => l.map(s => s.id)),
  [["b", "d"], ["a"]],
);
S.quiet = [
  { id: "q", name: "Odessa, Ukraine", cc: "UA", since: now - H },
  { id: "old", name: "Bahrain", cc: "BH", since: now - 900 * H, known: "Long-running" },
];
S.pops = [
  { cc: "UA", state: "down" },
  { cc: "FR", state: "ok" },
  { cc: "JP", state: "work" },
];
S.regions = [
  { net: "AWS", cc: "BH", state: "down", known: "x" },
  { net: "AWS", lon: 2.35, lat: 48.85, state: "ok" },
  { net: "Azure", lon: 139.7, lat: 35.7, state: "unknown" },
];
S.services = [
  { name: "X", level: "minor" },
  { name: "Y", level: "none" },
  { name: "Z", level: "unknown" },
];
const { parts, elsewhere } = dg.places(S, now);
const part = Object.fromEntries(parts.map(p => [p.name, p]));
assert.deepEqual(
  parts.map(p => p.name),
  dg.PARTS,
);
assert.deepEqual(
  elsewhere.map(s => s.id),
  ["c"],
);
assert.deepEqual(
  part.Americas.stories.map(s => s.id),
  ["a"],
  "a story one newsroom has gives way to better covered ones",
);
assert.deepEqual(
  part.Europe.net.quiet.map(q => q.id),
  ["q"],
);
assert.deepEqual(part.Europe.net.cdn, { up: 1, all: 2, fresh: 0 }, "offline for months isn't news");
assert.deepEqual(part.Europe.net.clouds, { up: 1, all: 1 });
assert.deepEqual(
  [part["Middle East"].net.quiet.length, part["Middle East"].net.old, part["Middle East"].net.clouds.up],
  [0, 1, 0],
);
assert.deepEqual(part.Asia.net.clouds, { up: 0, all: 0 }, "a region that hasn't been checked isn't counted");
assert.deepEqual(
  part.Africa.deadly.map(x => x.deaths),
  [23, 18],
);
assert.deepEqual(dg.internet(S).services, { all: 3, bad: [S.services[0]] });

// Headlines beside the lead have to say something else.
const post = (outlet, text, m) => ({ outlet, text, time: now - m * 6e4 });
const lead = story("x", "CU", 4, 5, 1, {
  title: "Cuba arrests dissident hours after US attack, activist group says",
  items: [
    post("AP", "Cuba arrests a dissident hours after the US attack, an activist group says", 5),
    post("CNN", "American Airlines and Delta cancel all flights to Havana through January", 10),
    post("NPR", "Could Havana invoke its war of the whole people doctrine again now?", 3),
    post("NBC", "Satellite images show crews clearing rubble from the bombed port", 9),
  ],
});
assert.deepEqual(
  dg
    .angles(lead)
    .map(i => i.outlet)
    .sort(),
  ["CNN", "NBC"],
);

// Chart labels never overlap.
const at = spread([10, 11, 12, 60, 61], 19).sort((a, b) => a - b);
for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 18.5, at.join());
console.log("All digest checks passed");
