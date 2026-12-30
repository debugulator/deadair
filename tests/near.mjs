// Checks on "Near you": warnings and forecasts for one spot, what counts as close, and that a source that can't be read is never shown as calm.
// Run: node tests/near.mjs
import assert from "node:assert";
import fs from "node:fs";
import { spot } from "./samples.mjs";

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u =>
  String(u).startsWith("http")
    ? new Response(JSON.stringify(spot(String(u)) || {}))
    : Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
console.debug = () => {};
const get = f => import(new URL(f, site));
await (await get("core/geo.js")).loadGeo();
const areas = await get("core/areas.js");
await areas.loadAreas();
const here = await get("feeds/here.js");
const near = await get("intel/near.js");
const { D, cleanPlace } = await get("core/state.js");
const now = Date.now();
const H = 36e5;
const seattle = { lat: 47.61, lon: -122.33, cc: "US", name: "Seattle" };

/* Half days start at 6 AM and 6 PM where the place is, whatever the time there */
for (const [t, tz, want] of [
  ["2026-12-30T03:00:00Z", "America/Los_Angeles", "Tonight, Wed, Wed night, Thu"], // 7 PM Tuesday
  ["2026-12-30T10:00:00Z", "America/Los_Angeles", "Tonight, Wed, Wed night, Thu"], // 2 AM Wednesday
  ["2026-12-30T14:00:00Z", "America/Los_Angeles", "Today, Wed night, Thu, Thu night"], // 6 AM exactly
  ["2026-12-30T10:00:00Z", "Asia/Kolkata", "Today, Wed night, Thu, Thu night"], // half-hour zone
])
  assert.equal(
    here
      .halves(Date.parse(t), tz)
      .map(h => h.name)
      .join(", "),
    want,
    `${t} in ${tz}`,
  );
assert.equal(
  new Date(here.halves(Date.parse("2026-12-30T10:00:00Z"), "Asia/Kolkata")[0].from).toISOString(),
  "2026-12-30T00:30:00.000Z",
);

/* Zones under one warning are one line, the place's own come first, and expired ones go */
{
  const w = (title, until, o) => ({
    title,
    sev: 1,
    from: now - H,
    until: now + until * H,
    where: ["A"],
    here: false,
    ...o,
  });
  const l = here.tidy(
    [
      w("Wind", 1),
      w("Wind", 3, { where: ["B"] }),
      w("Flood", 9, { sev: 2 }),
      w("Tide", 5, { here: true }),
      w("Old", -1),
    ],
    now,
  );
  assert.deepEqual(
    l.map(x => `${x.title} ${x.where.join("+")}`),
    ["Tide A", "Flood A", "Wind A+B"],
  );
  assert.equal(l[2].until, now + 3 * H);
}

/* A place, end to end */
const wait = async p => {
  here.visit(p);
  for (let i = 0; i < 100 && D.here.busy; i++) await new Promise(f => setTimeout(f, 20));
  return D.here.data;
};
{
  const d = await wait(seattle);
  assert.deepEqual(
    d.warnings.map(w => [w.title, w.here, w.sev]),
    [
      ["Coastal Flood Advisory", true, 1],
      ["Flood Watch", false, 2],
      ["Wind Advisory", false, 1],
    ],
    "another office's warnings aren't nearby",
  );
  assert.ok(
    d.parts.every(x => x.sky && /^(High|Low) \d+°$/.test(x.temp)),
    JSON.stringify(d.parts),
  );
}
assert.deepEqual(
  areas.areasNear(seattle, 60, "US").map(a => a.name),
  ["Washington"],
);
assert.ok(areas.areasNear({ lat: 45.52, lon: -122.68 }, 60, "US").length === 2, "Portland is next to Washington");

/* Distances and directions */
assert.equal(near.far(160.9, seattle), "100 miles");
assert.equal(near.far(1, seattle), "1 mile");
assert.equal(near.far(160.9, { cc: "DE" }), "160 km");
assert.equal(near.way(seattle, { lat: 47.52, lon: -122.34 }), "south");
assert.equal(near.way(seattle, { lat: 47.35, lon: -121.85 }), "southeast");
assert.equal(near.way(seattle, { lat: 50.3, lon: -122.8 }), "north");

/* The checks */
Object.assign(D, {
  space: { radio: 0, radiation: 0, geomagnetic: 1 },
  plants: [{ id: "p", name: "Columbia", lat: 46.47, lon: -119.33 }],
});
D.feeds.declared = [
  {
    id: "wy",
    title: "State of emergency in Wyoming: cyberattacks",
    place: "Wyoming, United States",
    cc: "US",
    declared: {},
  },
  {
    id: "nj",
    title: "State of emergency lifted in New Jersey",
    place: "New Jersey, United States",
    cc: "US",
    declared: { ended: now },
  },
];
const say = (p, blind = () => null) =>
  Object.fromEntries(near.checks(p, D, blind).map(c => [c.name, `${c.state}: ${c.say}`]));
{
  const c = say(seattle);
  assert.equal(c.Earthquakes, "ok: 2 this week, the strongest magnitude 1.7");
  assert.equal(c["States of emergency"], "ok: None found in Washington");
  assert.equal(c["Washington’s risk rating"], "ok: Nothing is adding to it");
  assert.equal(c["Power cuts"], "none: Not tracked");
  const blind = say(seattle, () => "Can’t check right now");
  const { declared } = D.feeds;
  const { space } = D;
  [D.feeds.declared, D.space] = [undefined, null];
  const early = say(seattle, () => "Checking");
  for (const k of ["Wildfires", "States of emergency", "Violence and accidents", "Space weather", "Internet outages"])
    assert.equal(early[k], "none: Checking", k + " before its feed answers");
  [D.feeds.declared, D.space] = [declared, space];
  for (const k of ["Wildfires", "Violence and accidents", "Internet outages"])
    assert.match(blind[k], /^none: /, k + " isn't called clear when its feeds are down");
  assert.match(say({ ...seattle, lat: 43, lon: -107.5, name: "Casper" })["States of emergency"], /^alert: In force/);
  assert.equal(
    say({ lat: 52.52, lon: 13.41, cc: "DE", name: "Berlin" })["States of emergency"],
    "none: Not tracked here",
  );
}
{
  const fire = { id: "f", cat: "fire", title: "Bolt Creek fire", lat: 47.72, lon: -121.95, sev: 1, time: now };
  D.events = [fire];
  assert.match(say(seattle).Wildfires, /^alert: Nearest is \d+ miles northeast$/);
  assert.equal(near.checks(seattle, D, () => null)[0].name, "Wildfires", "what needs attention comes first");
  D.events = [];
}

/* Stories that could reach a place need a reason, and local news has to be local */
{
  const story = (title, n, place, kind) => ({
    id: title,
    kind,
    title,
    place,
    items: [{ text: title }],
    outlets: Array.from({ length: n }, (_, i) => "o" + i),
  });
  D.links = [{ from: "c:US", to: "c:CU", type: "attack" }];
  D.stories = [
    story(
      "Cuba arrests dissident hours after attack",
      9,
      { cc: "CU", lat: 22, lon: -79, rough: true, name: "Cuba" },
      "conflict",
    ),
    story("Storm floods streets in Cuba", 9, { cc: "CU", lat: 22, lon: -79, rough: true, name: "Cuba" }, "disaster"),
    story("Election results announced in Chad", 20, { cc: "TD", lat: 15, lon: 19, rough: true, name: "Chad" }),
    story("Oil prices jump after tanker attack", 5, { cc: "YE", lat: 15, lon: 44, rough: true, name: "Yemen" }),
    story("Tacoma warehouse fire spreads", 5, { cc: "US", lat: 47.25, lon: -122.44, name: "Tacoma, United States" }),
  ];
  assert.deepEqual(
    near.reaches(seattle, D).map(x => `${x.s.title.split(" ")[0]}: ${x.why}`),
    ["Cuba: The United States is involved.", "Oil: Could affect fuel prices."],
  );
}
{
  const post = (outlet, text, h = 2) => ({ outlet, text, time: now - h * H, url: "https://x.example" });
  D.reports.news = [
    post("Seattle Times", "Some power outages are expected to last through Wednesday, utility says."),
    post("Seattle Times", "Seattle's 50 best restaurants, where a fire is always burning"),
    post("Seattle Times", "Police in Chicago arrest two after shooting"),
    post("Reuters", "Ferry service in Seattle suspended after crash"),
    post("Reuters", "Fire closes a road in Miami"),
    post("KUOW", "Old storm news", 60),
  ];
  assert.deepEqual(
    near.localNews(seattle, D).map(r => r.text.slice(0, 12)),
    ["Some power o", "Ferry servic"],
  );
}

/* A saved place is checked before it's used */
assert.deepEqual(cleanPlace({ lat: 1, lon: 2, cc: "GA", name: "X".repeat(99) }), {
  lat: 1,
  lon: 2,
  cc: "GA",
  name: "X".repeat(60),
  found: false,
});
for (const bad of [
  null,
  {},
  { lat: 100, lon: 0, cc: "US", name: "x" },
  { lat: 1, lon: 1, cc: "us", name: "x" },
  { lat: 1, lon: 1, cc: "US" },
])
  assert.equal(cleanPlace(bad), null);
{
  const at = Date.now();
  const told = (cc, name, lat, lon) =>
    near.localNews(
      { cc, name, lat, lon },
      {
        reports: {
          news: [
            { text: "Two arrested after fire at the central market", outlet: "KT Press", home: "RW", time: at - 36e5 },
          ],
        },
      },
      at,
    ).length;
  assert.equal(told("RW", "Kigali", -1.95, 30.06), 1, "a small country's own newsroom is local there");
  assert.equal(told("UG", "Kampala", 0.32, 32.58), 0, "and not next door");
}
console.log("All Near you checks passed");
