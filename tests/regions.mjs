// Checks for the regional breakdown, the conflict data, travel advice by region and the Project 2025 trackers.
// Run: node tests/regions.mjs
import assert from "node:assert";
import fs from "node:fs";

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
const geo = await import("../site/core/geo.js");
const A = await import("../site/core/areas.js");
const R = await import("../site/intel/regional.js");
const Warned = await import("../site/intel/warned.js");
const B = await import("../site/intel/blueprint.js");
const local = await import("../site/feeds/local.js");
const deaths = await import("../scripts/deaths.mjs");
const plan = await import("../scripts/blueprint.mjs");
const lib = await import("../scripts/lib.mjs");
await geo.loadGeo();
assert.equal(A.areaAt(0, 0), null, "nothing before the borders load");
await A.loadAreas();
const at = (lon, lat, o) => {
  const a = A.areaAt(lon, lat, o);
  return a && `${a.name}, ${a.cc}`;
};
const now = Date.now();
const h = 36e5;

/* Which region a point is in */
for (const [lon, lat, want] of [
  [-107.4, 24.8, "Sinaloa, MX"],
  [30.72, 46.48, "Odesa, UA"],
  [34.1, 44.95, "Crimea, UA"],
  [25.35, 13.63, "North Darfur, SD"],
  [13.15, 11.84, "Borno, NG"],
  [-122.33, 47.6, "Washington, US"],
  [34.43, 31.48, "Gaza, PS"],
  [44.06, 9.56, "Somaliland, SO"],
  [-40, 30, null],
])
  assert.equal(at(lon, lat), want);
assert.equal(at(-70.76, 7.09, { cc: "CO" }), "Arauca, CO", "a border town stays in its own country");
const cities = JSON.parse(fs.readFileSync(new URL("data/cities.json", site)));
const wrong = cities.filter(([, cc, lon, lat]) => A.areaAt(lon, lat, { cc })?.cc !== cc);
assert.ok(wrong.length < cities.length * 0.006, `${wrong.length} cities land in the wrong country`);
for (const a of A.areas) {
  assert.ok(geo.ctry.has(a.cc) || a.name, a.id);
  assert.ok(
    a.polygons.every(p => p.every(r => r.length > 3 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1])),
    a.name + " has an open border",
  );
}
assert.equal(new Set(A.areas.map(a => a.id)).size, A.areas.length, "every id is unique");
for (const n of ["Crimea", "Donetsk", "Abkhazia", "Jammu and Kashmir", "Western Sahara", "Somaliland"])
  assert.ok(A.areas.find(a => a.name === n)?.note, n + " is marked as disputed");

/* Headlines that name a region */
for (const [text, want] of [
  ["Gunmen kill 12 people in Zamfara State, Nigeria", "Zamfara State, Nigeria"],
  ["At least nine soldiers are killed in Borno, Nigeria, by militants", "Borno, Nigeria"],
  ["A clash between cartels leaves 8 dead in Sinaloa, Mexico", "Sinaloa, Mexico"],
  ["Northern Nigeria faces a wave of attacks", "Nigeria"],
  ["Paulo Guerrero is killed", null],
])
  assert.equal(geo.findPlace(text)?.name ?? null, want, text);

/* Scoring */
{
  const { tollPoints: t } = await import("../site/intel/rules.js");
  assert.equal(t(10), 0);
  assert.equal(Math.round(t(100)), 18);
  assert.equal(t(1000), 36);
  assert.equal(t(50000), 36);
  assert.equal(t(0), 0);
}
const ev = (o, ...dead) => ({
  id: "rep:" + o.place,
  src: "News reports",
  cat: "conflict",
  sev: 2,
  title: "Attack",
  time: now - h,
  items: dead.map((d, i) => ({ text: "r" + i, time: now - h * (i + 1), deaths: d })),
  ...o,
});
const D = {
  deaths: {
    from: "2026-01",
    to: "2026-11",
    unplaced: {},
    regions: { "MEX-2711": [1480, 600, []], "MEX-2706": [140, 90, []], "NGA-2839": [3, 1, []] },
  },
  events: [
    ev({ place: "Culiacán, Mexico", cc: "MX", lon: -107.4, lat: 24.8 }, 8, 2),
    ev({ place: "Mexico", cc: "MX", lon: -102, lat: 23, rough: true }, 90),
    ev({ place: "Darfur, Sudan", cc: "SD", lon: 25, lat: 13.5 }, 40),
  ],
  quiet: [
    {
      id: "q",
      cc: "MX",
      signals: [
        {
          ne: "2711",
          cc: "MX",
          lon: 0,
          lat: 0,
          weight: 1,
          drop: 0.6,
          since: now - h,
          says: "60% of its internet routes disappeared",
          kind: "internet",
        },
      ],
    },
    {
      id: "v",
      cc: "VE",
      signals: [
        { whole: true, cc: "VE", lon: -66, lat: 7, weight: 1, drop: 0.3, since: now - h, says: "x", kind: "internet" },
      ],
    },
  ],
};
const l = R.rateRegions(D, now);
const sin = l.find(r => r.id === "MEX-2711");
assert.equal(l[0].id, "MEX-2711");
assert.deepEqual(
  sin.parts.map(p => p.key),
  ["conflict", "internet"],
);
assert.ok(sin.parts[0].why[0].includes("January to November 2026"));
assert.equal(l.filter(r => r.cc === "SD").length, 0, "Darfur covers five regions, so it isn't put in one");
assert.equal(l.filter(r => r.cc === "MX").length, 2, "a report that only says Mexico isn't put in a state");
assert.ok(!l.some(r => r.cc === "VE"), "a national drop isn't pinned on one region");
assert.ok(l.every(r => r.score <= 100 && r.score >= 0));
const cut = R.breakdown("risk", { regional: l, quiet: D.quiet, deaths: D.deaths }, now);
assert.ok(
  cut.split.has("MX") && !cut.split.has("NG") && !cut.split.has("VE"),
  "only countries with enough regional data are split",
);
assert.equal(R.breakdown("net", { regional: l, quiet: D.quiet }, now).levels.get("MEX-2711"), 3);
assert.equal(R.breakdown("wars", D, now).levels.get("MEX-2706"), 2);
assert.equal(R.darkCountries(D.quiet, now).get("VE"), 2);

/* Travel advice that names a region */
const blocks = [
  ["h2", "Areas where FCDO advises against all but essential travel"],
  ["h3", "State of Baja California"],
  ["p", "FCDO advises against travel to Tijuana."],
  ["p", "There is another state called Baja California Sur."],
  ["h3", "North"],
  ["p", "FCDO advises against all travel to:"],
  ["li", "Sinaloa"],
  ["h2", "Before you travel"],
  ["p", "Sinaloa has beaches."],
].map(([tag, text]) => ({ tag, text }));
const told = n => Warned.adviceNaming(A.areaNamed("MX", n), blocks);
assert.equal(told("Baja California").length, 2);
assert.deepEqual(told("Baja California Sur"), ["There is another state called Baja California Sur."]);
assert.deepEqual(told("Sinaloa"), ["FCDO advises against all travel to: Sinaloa"]);
assert.deepEqual(told("Oaxaca"), []);

/* Which regions official warnings cover */
{
  const b = l =>
    l
      .trim()
      .split("\n")
      .map(x => ({ tag: x.trim().split(": ")[0], text: x.trim().split(": ").slice(1).join(": ") }));
  const points = (cc, advice, travel) =>
    Object.fromEntries(
      Warned.warnedIn(
        cc,
        { advice: { [cc]: { cc, words: ["Avoid parts"], changed: 1, ...advice } }, travel },
        Date.now(),
      ).map(([a, l]) => [a.name, Math.round(l.reduce((n, w) => n + w.pts, 0) * 10) / 10]),
    );
  const ng = points("NG", {
    level: 2,
    parts: b(`h2: Areas where FCDO advises against travel
      h3: North East Nigeria
      p: FCDO advises against all travel to:
      li: Borno State
      p: FCDO advises against all but essential travel to:
      li: Bauchi State
      h3: South East and South South Nigeria
      p: FCDO advises against all travel to the riverine areas (the river and swamp locations) of Delta and Bayelsa States.
      p: FCDO advises against all but essential travel to:
      li: Abia State
      p: Find out more about why FCDO advises against travel. Lagos is busy.`),
  });
  assert.deepEqual(ng, { Abia: 7, Bauchi: 7, Bayelsa: 4, Borno: 10, Delta: 4 });
  const mx = points("MX", {
    level: 1,
    parts: b(`h2: Areas where FCDO advises against all but essential travel
      h3: State of Baja California
      p: FCDO advises against all but essential travel to the city of Tijuana, except:
      li: the federal toll road to Sonora
      p: There is another state called Baja California Sur that is unaffected by these warnings.
      h3: State of Zacatecas
      p: FCDO advises against all but essential travel to the state of Zacatecas.`),
  });
  assert.deepEqual(mx, { "Baja California": 2, Zacatecas: 7 });
  const ua = points("UA", {
    level: 2,
    parts: b(`h2: Areas where FCDO advises against travel
      h3: Border with Belarus
      p: FCDO advises against all travel to within 50km of the border with Belarus in the following regions:
      li: Volyn
      h3: All other regions of Ukraine
      p: FCDO advises against all travel to all other regions of Ukraine (with the exception of some Western regions; see below).
      h2: Areas where FCDO advises against all but essential travel
      p: FCDO advises against all but essential travel to the following regions in western Ukraine:
      h3: All parts:
      li: Lviv
      h3: Parts further than 50km from the border with Belarus:
      p: (see Border with Belarus above)
      li: Volyn`),
  });
  assert.equal(ua.Kharkiv, 10, "every region that isn't an exception");
  assert.equal(ua.Lviv, 7);
  assert.equal(ua.Volyn, 7);
  const { against } = await import("../site/feeds/advice.js");
  const th = points("TH", {
    level: 1,
    parts: against(
      b(`h2: Areas where FCDO advises against travel
      h2: Southern Thailand near the Thailand-Malaysia border
      p: FCDO advises against all but essential travel to:
      li: Pattani
      li: Yala
      p: Phuket is a popular island.
      h2: Before you travel
      p: Bangkok is busy.`),
    ),
  });
  assert.deepEqual(th, { Pattani: 7, Yala: 7 }, "advice can sit under a heading of its own");
  const mp = points("IN", {
    level: 1,
    parts: b(`h2: Areas where FCDO advises against travel
      h3: Manipur
      p: FCDO advises against all but essential travel to the state of Manipur including the capital, Imphal. Curfews continue in parts of Manipur.`),
  });
  assert.deepEqual(mp, { Manipur: 7 });
  const today = new Date().toISOString().slice(0, 10);
  const all = points("SY", { level: 4 }, { us: { made: today, list: { SY: [4, today, "u"] } } });
  assert.ok(
    Object.values(all).length > 10 && Object.values(all).every(x => x === 10),
    "a whole-country warning covers every region",
  );
  assert.deepEqual(
    points("NG", { level: 0 }, { us: { made: today, list: { NG: [2, today, "u"] } } }),
    {},
    "an unclear warning isn't guessed at",
  );
}

/* Reading the conflict data */
assert.deepEqual(
  [...lib.rows('\uFEFFa,b\r\n"x, ""y""",2\n"line\nbreak",3\nbroken\n')],
  [
    { a: 'x, "y"', b: "2" },
    { a: "line\nbreak", b: "3" },
  ],
);
const link = f => `<a href="/downloads/candidateged/${f}">`;
const picked = deaths.pick(
  [
    "GEDEvent_v26_0_11.csv",
    "GEDEvent_v26_0_10.csv",
    "GEDEvent_v26_01_26_09.csv",
    "GEDEvent_v26_01_26_06.csv",
    "GEDEvent_v26_0_3.csv",
    "GEDevent_v26_0_11.xlsx",
  ]
    .map(link)
    .join(""),
);
assert.deepEqual(
  picked.files.map(f => f.path.split("/").pop()),
  ["GEDEvent_v26_01_26_09.csv", "GEDEvent_v26_0_11.csv", "GEDEvent_v26_0_10.csv", "GEDEvent_v25_01_25_12.csv"],
);
assert.equal(picked.newest.month, 11);
const row = o => ({
  id: "1",
  date_end: "2026-05-02 00:00:00.000",
  best: "5",
  longitude: "-107.4",
  latitude: "24.8",
  where_prec: "1",
  adm_1: "Sinaloa state",
  country: "Mexico",
  side_a: "A",
  side_b: "B",
  ...o,
});
const t = deaths.tally(
  [
    row(),
    row(),
    row({ id: "2", where_prec: "6" }),
    row({ id: "3", date_end: "2024-01-01" }),
    row({ id: "4", country: "Yemen (North Yemen)", adm_1: "", longitude: "44.02", latitude: "13.58" }),
  ],
  { year: 2026, month: 11 },
);
assert.deepEqual(t.regions["MEX-2711"], [5, 1, ["A and B"]], "repeats count once");
assert.deepEqual(t.unplaced, { MX: [5, 1] });
assert.ok(Object.keys(t.regions).some(id => A.area(id).name === "Taiz"));
assert.equal(t.to, "2026-11");
{
  const g = deaths.tally(
    [
      row({ id: "g", country: "Israel", adm_1: "Gaza strip", longitude: "34.36", latitude: "31.42" }),
      row({ id: "s", country: "Israel", adm_1: "HaDarom", longitude: "34.6", latitude: "31.52" }),
    ],
    { year: 2026, month: 11 },
  ).regions;
  assert.deepEqual(
    Object.keys(g)
      .map(id => A.area(id).name)
      .sort(),
    ["Gaza", "Southern"],
    "Gaza isn't counted as Israel",
  );
}
assert.throws(() => deaths.check(t), /look right/, "a nearly empty file is refused");
assert.throws(() => deaths.check(null));
assert.deepEqual(
  local.cleanDeaths({
    from: "2026-01",
    to: "2026-11",
    regions: { a: [1, 2, [3]], b: "x" },
    unplaced: { MX: [1, 1], "<b>": [1, 1] },
  }),
  { from: "2026-01", to: "2026-11", regions: { a: [1, 2, ["3"]] }, unplaced: { MX: [1, 1] } },
);

/* Downloads only go where they're meant to */
{
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: "https://evil.example/x" } });
  await assert.rejects(lib.get("https://ucdp.uu.se/x"), /unexpected address/);
  globalThis.fetch = async () => new Response("x".repeat(50));
  await assert.rejects(lib.get("https://ucdp.uu.se/x", { max: 10 }), /too big/);
  await assert.rejects(lib.get("http://ucdp.uu.se/x"), /unexpected address/);
  globalThis.fetch = real;
}

/* Project 2025 trackers */
const goal = (id, progress, o = {}) => ({
  id: "abcdefghij" + id,
  agency: "Dept. of Energy",
  objective: 'Ends a "rule] here',
  progress,
  subjects: [{ id: "s", name: "energy", objectives: ["x"] }],
  sources: [],
  ...o,
});
const page = `<script>self.__next_f.push([1,${JSON.stringify('x:{"objectives":' + JSON.stringify([goal(1, "COMPLETED", { dateCompleted: "2025-03-04T05:00:00.000Z" }), goal(2, "IN_PROGRESS", { courtOrders: ["c"] }), goal(3, "NOT_STARTED")]) + ',"z":1}')}])</script>`;
const got = plan.slim(plan.goals(page));
assert.equal(got.goals.length, 3);
assert.deepEqual(got.goals[0].slice(1), ["Dept. of Energy", 'Ends a "rule] here', 2, "2025-03-04", [0], 0]);
assert.equal(got.goals[1][6], 1);
assert.throws(() => plan.goals("<html>new design</html>"), /changed/);
assert.throws(() => plan.check(got), /look right/);
assert.deepEqual(
  plan.agency(
    '"","Project 2025 Chapter 12: U.S. Department of Energy"\n,DEPARTMENT,PROPOSAL,TRUMP COMPLETED,TRUMP ATTEMPTED,TRUMP PROPOSED\n,DOE,End the first thing,"Rule, final",tried,\n,DOE,End the second thing,,,plan\n,DOE,End the third thing,,,\n',
  ),
  ["Department of Energy", 3, 1, 0, 1],
);
assert.deepEqual(plan.stated("x\n,over 53 percent (283) of the 532 proposals tracked"), [283, 532]);
const s = B.summary(
  { ...got, second: { updated: "2026-02", agencies: [["Department of Energy", 3, 1, 0, 1]] } },
  Date.parse("2025-04-01"),
);
assert.equal(s.share, 0.5);
assert.equal(s.done, 1);
assert.equal(s.second.acted, 2);
assert.equal(s.months.at(-1).n, 1);
assert.equal(B.summary(null), null);
assert.equal(local.cleanBlueprint({ goals: "x" }), null);
console.log("All regional checks passed");
