// Quick checks on the parts most likely to go wrong: reading headlines and explaining quiet spots.
// Run: node tests/unit.mjs
import assert from "node:assert";
import fs from "node:fs";
const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => ({
  ok: true,
  headers: { get: () => null },
  json: async () => JSON.parse(fs.readFileSync(new URL(u, site))),
});
globalThis.localStorage = { getItem: () => null, setItem() {} };
const geo = await import(new URL("core/geo.js", site));
const load = async (...files) => Object.assign({}, ...(await Promise.all(files.map(f => import(new URL(f, site))))));
const src = await load(
  "feeds/http.js",
  "feeds/social.js",
  "feeds/markets.js",
  "feeds/advice.js",
  "feeds/wikipedia.js",
  "core/text.js",
  "intel/merge.js",
);
const net = await load("feeds/network.js", "intel/quiet.js");
await geo.loadGeo();

for (const [text, kind, place, dead] of [
  [
    "The United States launches an attack on Havana Harbor in Havana, Cuba, triggering concern",
    "conflict",
    "Havana, Cuba",
    0,
  ],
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
  const r = src.report({ text, live: true });
  assert.equal(r.kind, kind, text);
  if (kind) {
    assert.equal(r.place?.name, place, text);
    assert.equal(r.deaths, dead, text);
  }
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
]) {
  const r = src.report({ text, live: true });
  assert.equal(r.place?.name ?? null, place, text);
  assert.equal(!!r.talk, talk, text);
}

const now = Date.now();
const h = 36e5;
const ve = { cc: "VE", lon: -66, lat: 7 };
const drop = { id: "a", name: "Venezuela", ...ve, drop: 0.3, whole: true, since: now - 2 * h, says: "" };
const pop = { id: "cf:CCS", name: "Caracas", code: "CCS", lon: -66.9, lat: 10.5, state: "down", since: now - h };
const cut = {
  cat: "outage",
  sev: 2,
  title: "Power outage hits Caracas",
  cc: "VE",
  lon: -66.9,
  lat: 10.5,
  time: now - h,
};
let q = net.quietSpots({ drops: [drop], pops: [pop] }, [], [cut]);
assert.equal(q.length, 1);
assert.equal(q[0].signals.length, 2);
assert.equal(q[0].causes[0].e.title, cut.title);
q = net.quietSpots({ drops: [drop] }, [{ cat: "quake", mag: 4.8, sev: 1, lon: -66, lat: 7, time: now - 3 * h }]);
assert.equal(q[0].causes.length, 0, "a small earthquake shouldn't be offered as a reason");
const near = title =>
  net.quietSpots({ pops: [pop] }, [{ cat: "incident", sev: 1, title, lon: -66.9, lat: 10.5, time: now - 3 * h }])[0]
    .causes.length;
assert.equal(near("Four killed as jet crashes near airport"), 0);
assert.equal(near("Explosion at power substation"), 1);

// Prediction markets: only ones about danger, one per question, tied to the country at risk.
const an = await import(new URL("intel/analysis.js", site));
const end = new Date(now + 40 * 24 * h).toISOString();
const mk = (question, p, volume24hr, x = {}) => ({
  question,
  outcomes: '["Yes","No"]',
  outcomePrices: JSON.stringify([String(p), String(1 - p)]),
  volume24hr,
  active: true,
  closed: false,
  endDate: end,
  oneDayPriceChange: 0.05,
  ...x,
});
const ev = (title, vol, ...markets) => ({ id: title, slug: "s", title, volume24hr: vol, endDate: end, markets });
const ms = src.pickMarkets(
  [
    ev("Will the U.S. invade Cuba in 2026?", 2e6, mk("Will the U.S. invade Cuba in 2026?", 0.0355, 2e6)),
    ev("Will China invade Taiwan by end of 2026?", 4e5, mk("Will China invade Taiwan by end of 2026?", 0.02, 4e5)),
    ev("Will China invade Taiwan by June 30, 2027?", 3e4, mk("Will China invade Taiwan by June 30, 2027?", 0.05, 3e4)),
    ev(
      "Cuban airspace closed by...?",
      5e4,
      mk("Cuban airspace closed by December 31?", 0.08, 3e4, { endDate: new Date(now + 48 * h).toISOString() }),
      mk("Cuban airspace closed by March 31?", 0.3, 1e4),
    ),
    ev(
      "Israel military action against Lebanon on...?",
      7e5,
      mk("Israel military action against Lebanon on December 29?", 0.9, 5e5),
      mk("Israel military action against Lebanon on December 30?", 0.8, 1e5),
    ),
    ev("Russia x Ukraine Ceasefire by...?", 5e4, mk("Russia x Ukraine ceasefire by June 30, 2027?", 0.2, 5e4)),
    ev(
      "Israel x Iran ceasefire continues through...?",
      2e5,
      mk("Israel x Iran ceasefire continues through January 31?", 0.7, 2e5),
    ),
    ev(
      "Russia military action against EU country by...?",
      9e4,
      mk("Russia military action against EU country by March 31?", 0.04, 9e4),
    ),
    ev("Cuba leader Miguel Diaz-Canel in US custody by...?", 7e5, mk("x", 0.1, 7e5)),
    ev("French Presidential Election Winner", 7e5, mk("x", 0.1, 7e5)),
  ],
  now,
);
assert.deepEqual(
  ms.map(m => [m.ccs.join("+"), m.dir]),
  [
    ["CU", 1],
    ["LB", 1],
    ["TW", 1],
    ["IL+IR", -1],
    ["", 1],
    ["CU", 1],
    ["RU+UA", -1],
  ],
);
assert.equal(ms[5].title, "Cuban airspace closed by March 31?", "prefer a date with time left");
assert.equal(
  an.rate(
    {
      events: [
        {
          id: "w",
          cat: "weather",
          sev: 3,
          src: "US National Weather Service",
          warning: true,
          cc: "US",
          title: "Blizzard Warning",
          time: now - h,
        },
      ],
      quiet: [],
      wars: {},
      markets: [],
    },
    now,
  )[0].change,
  0,
  "a new warning isn't a trend",
);
{
  const zone = i => ({
    id: "w" + i,
    cat: "weather",
    sev: 2,
    src: "US National Weather Service",
    warning: true,
    cc: "US",
    title: "Blizzard Warning",
    time: now - h,
  });
  const pts = n =>
    an.rate({ events: Array.from({ length: n }, (_, i) => zone(i)), quiet: [], wars: {}, markets: [] }, now)[0];
  assert.equal(pts(1).score, 2);
  assert.equal(pts(12).score, 4, "one storm in many zones counts at most double");
  assert.equal(pts(12).parts[0].why[0], "Blizzard Warning in 12 areas");
}
assert.deepEqual(
  [
    geo.findPlace(
      "At least three people were killed in a powerful storm that barreled through the East Coast, as another is set to hit California",
    ),
  ].map(p => [p.cc, p.rough]),
  [["US", true]],
);
assert.equal(geo.findPlace("Cyclone nears the east coast of Australia").cc, "AU");
assert.equal(geo.findPlace("Fire near Portland, Oregon, on the West Coast").rough, false);
assert.equal(ms[1].title, "Israel military action against Lebanon on December 29?");

// Ratings: explainable, capped, and a new attack shows up as a rise.
const rep = (cc, place, deaths, ago, n = 1) => ({
  id: cc + ago,
  cat: "conflict",
  cc,
  place,
  sev: 1,
  time: now - ago * h,
  items: Array.from({ length: n }, (_, i) => ({
    text: `US airstrike kills ${deaths} in ${place}, update ${i}`,
    outlet: "Outlet " + i,
    deaths,
    time: now - ago * h,
    place: { name: place, cc },
  })),
});
assert.equal(
  an.standing({ tier: 1, names: ["Mexican drug war"] }),
  "Cartel and gang violence (Mexican drug war): 10,000 or more deaths this year or last",
  "Mexico isn't at war",
);
assert.match(an.standing({ tier: 1, names: ["Russo-Ukrainian war"] }), /^Major armed conflict \(Russo-Ukrainian war\)/);
assert.match(an.standing({ tier: 2 }), /^Armed conflict: 1,000/);
const rs = an.rate(
  {
    events: [
      rep("CU", "Havana, Cuba", 4, 5, 6),
      rep("UA", "Kyiv, Ukraine", 8, 30, 6),
      { id: "eq", cat: "quake", mag: 3.6, sev: 1, src: "USGS", cc: "JP", time: now },
    ],
    quiet: [],
    wars: { UA: { tier: 1 } },
    markets: ms,
  },
  now,
);
const by = Object.fromEntries(rs.map(r => [r.cc, r]));
assert.ok(by.CU.change >= 15 && by.CU.score < 60, "Cuba " + JSON.stringify([by.CU.change, by.CU.score]));
assert.ok(by.UA.score > by.CU.score);
assert.ok(!by.JP, "a small quake isn't a risk");
assert.ok(!by.US);
for (const r of rs) {
  for (const p of r.parts)
    assert.ok(
      Math.abs(p.items.reduce((n, i) => n + i.pts, 0) - p.raw) < 1e-6 && Math.round(Math.min(p.raw, p.max)) === p.pts,
      "the reasons add up to the points",
    );
  assert.ok(r.score <= 100);
  assert.equal(
    r.score,
    r.parts.reduce((n, p) => n + p.pts, 0),
  );
  assert.ok(r.parts.every(p => p.why.length));
}
assert.ok(
  an.brief({ ratings: rs, events: [], quiet: [], markets: ms }, now)[0].text.startsWith("Cuba is rising fastest"),
);
assert.ok(
  !an
    .brief({ ratings: [{ ...by.UA, change: 20 }], events: [], quiet: [], markets: [] }, now)[0]
    .text.includes("deaths this year"),
  "a long-running war isn't why today changed",
);
{
  const storm = x => ({ id: x.title, cat: "storm", ongoing: true, time: now, ...x });
  const lines = events => an.brief({ ratings: [], events, quiet: [], markets: [] }, now).map(l => l.text);
  assert.deepEqual(
    lines([storm({ title: "State of emergency in Virginia: storms", declared: { cause: "storm" } })]),
    [],
  );
  assert.deepEqual(lines([storm({ title: "Tropical Cyclone GRANT-26" })]), ["One tropical storm is active: GRANT-26."]);
}

const pp = (d, text = "Pentagon pizza tracker") => ({
  indexedAt: new Date(now - d * 24 * h).toISOString(),
  record: { text },
});
const pz = src.pizzaCount(
  [pp(0.1), pp(0.2), pp(0.3), pp(0.4), pp(2.5), pp(0.5, "nice pizza")],
  Array.from({ length: 40 }, (_, i) => pp(15 + i)),
  now,
);
assert.equal(pz.today, 4);
assert.equal(pz.perDay[11], 1);
assert.equal(pz.level, 1);
assert.ok(pz.usual > 0.9 && pz.usual < 1.1);

// Who is acting against whom.
const rel = await import(new URL("intel/relations.js", site));
for (const [text, want] of [
  [
    "The United States launches an attack on Havana Harbor in Havana, Cuba, triggering widespread concern",
    "US>CU attack",
  ],
  [
    "Saudi Arabia intercepts three drones over its airspace fired by the Houthis from the Houthi-controlled territory of Yemen.",
    "Houthis>SA attack",
  ],
  [
    "At least three civilians are killed during fighting in Taiz, Yemen, between the Houthis and Yemen's government",
    "Houthis>YE clash",
  ],
  ["Eight people are killed in Russian drone strikes in Kyiv and Barvinkove, Kharkiv Oblast, Ukraine.", "RU>UA attack"],
  ["Ukraine strikes Russian oil refinery in Ryazan", "UA>RU attack"],
  ["Israeli airstrike kills 14 in southern Lebanon", "IL>LB attack"],
  ["Cuba severs diplomatic relations with the United States in response", "CU>US diplomatic"],
  ["Major airlines halt flights to Cuba after US air strikes", "US>CU attack"],
  [
    "The Dominican Republic government seizes 70,000 gallons of fuel from the Comoros Islands-flagged merchant vessel Grace docked in Bajos de Haina, on the suspicion that it was bound for Cuba.",
    null,
  ],
  [
    "The U.S. Federal Aviation Administration issues restrictions on U.S. aircraft operating in Cuban airspace following the U.S. strikes.",
    x => !/incident/.test(x || ""),
  ],
  [
    "Russian President Vladimir Putin confirmed that a Russian cruise missile crossed into Finland last week in what he called an unintentional incident.",
    "RU>FI incident",
  ],
  ["Did Cuba's missiles, drones really pose a threat to the US?", null],
  ["From the Bay of Pigs to Havana air strikes: A timeline of US-Cuba tensions", null],
  [
    "In a call with Finland's president, Russian President Vladimir Putin said that a cruise missile shot down by Finland last week had entered Finnish airspace due to a technical malfunction.",
    "FI>RU incident",
  ],
  [
    "The Sudanese Armed Forces subdues a cross-border attack from Ethiopia by the Rapid Support Forces and claims to have killed dozens of militants.",
    "Rapid Support Forces>SD attack",
  ],
  [
    "Yemen's government says it has bombed Houthi positions in Taiz, Lahij and Marib amid intense fighting.",
    "YE>Houthis attack",
  ],
  [
    "Seven people are killed and 60 others are injured in a Houthi drone strike on a school in Taiz, Yemen.",
    "Houthis>YE attack",
  ],
  ["Ukraine shoots down 45 Russian drones overnight", "RU>UA attack"],
  ["Drone attack kills Indian seafarer on Antigua and Barbuda-flagged vessel", null],
  ["Gunmen kill at least 21 in Nigeria's northwest ahead of election rally", null],
  [
    "At least 23 civilians are killed and 33 others are injured in clashes between the Sudanese Armed Forces and Rapid Support Forces in and around Metemma, Amhara Region, Ethiopia.",
    "SD>Rapid Support Forces clash",
  ],
]) {
  const r = src.report({ text });
  const l = rel.link(text, r.place);
  const got = l ? `${l.from.slice(2)}>${l.to.slice(2)} ${l.type}` : null;
  typeof want === "function" ? assert.ok(want(got), text) : assert.equal(got, want, text);
}
const reps = [
  "Russian drone strikes kill 4 in Kharkiv, Ukraine",
  "Russian missiles hit Kyiv",
  "Ukraine strikes Russian oil refinery in Ryazan",
].map(text => src.report({ text, time: now - h }));
const ls = rel.links(reps, now);
const act = rel.activity(ls, ms);
assert.equal(ls[0].id, "c:RU>c:UA:attack");
assert.equal(ls[0].n, 2);
assert.equal(act.find(a => a.cc === "RU").out, 2);
assert.equal(act.find(a => a.cc === "RU").in, 1);
assert.ok(act.find(a => a.cc === "CN").odds.length, "China is the one that would act on Taiwan");

// What governments do to their own people. Same rules for every country.
const hm = await import(new URL("intel/home.js", site));
for (const [text, want, cc] of [
  ["Security forces open fire on protesters in Dhaka, Bangladesh, killing nine", "force", "BD"],
  ["Trump deploys National Guard troops to Chicago", "force", "US"],
  ["French police fire tear gas at demonstrators in Paris", "force", "FR"],
  ["Opposition leader detained in Kampala, Uganda, ahead of vote", "jail", "UG"],
  ["A court in Russia sentences an activist to 12 years in prison", "jail", "RU"],
  ["Iran imposes internet blackout as protests spread", "silence", "IR"],
  ["President declares martial law in South Korea", "powers", "KR"],
  ["Junta in Mali extends transition, bans opposition parties", "grip", "ML"],
  [
    "Pakistani security personnel closes an Al Jazeera office in Islamabad following the government's order to ban its operations in the country",
    "silence",
    "PK",
  ],
  [
    "The Nigerian Court of Appeal upholds a ruling invalidating the African Democratic Congress's nomination of former vice president Atiku Abubakar",
    "grip",
    "NG",
  ],
  ["The Supreme Court of Thailand suspends 25 senators from their legislative duties", "grip", "TH"],
  ["Italy bans social media accounts for those younger than 13", null],
  ["A state of emergency is declared in Christchurch in New Zealand as a bushfire threatens West Melton", null],
  ["Governor declares state of emergency in Wyoming after winter storm", null],
  ["Soldiers kill 12 militants in raid near Maiduguri, Nigeria", null],
  ["Coup anniversary marked in Chile", null],
  ["Major airlines halt flights to Cuba after US air strikes", null],
]) {
  assert.equal(hm.sign(text), want, text);
  if (want)
    assert.equal(hm.pressure([{ ...src.report({ text, kind: "civic" }), time: now - h }], [], now)[0]?.cc, cc, text);
}
assert.equal(
  hm
    .pressure(
      [
        {
          ...src.report({ text: "Israeli troops open fire on demonstrators in southern Lebanon", kind: "civic" }),
          time: now - h,
        },
      ],
      [],
      now,
    )
    .filter(x => x.cc === "LB").length,
  0,
  "another country's army isn't Lebanon's government",
);

// Close calls, chokepoints, warnings and hostile input.
const zap = [{ id: "p", name: "Zaporozhye", lon: 34.586, lat: 47.512 }];
const shell = { id: "x", cat: "conflict", title: "Shelling", lon: 34.4, lat: 47.6, time: now - h, sev: 1 };
assert.equal(an.plantsAtRisk(zap, [shell], [], now).length, 1);
assert.equal(
  an.plantsAtRisk(zap, [{ ...shell, cat: "storm", sev: 3, declared: {} }], [], now).length,
  0,
  "a state of emergency covers a whole state, so it isn't near anything",
);
assert.equal(
  an.plantsAtRisk(zap, [{ ...shell, rough: true }], [], now).length,
  0,
  "a country-centre pin isn't close to anything",
);
assert.equal(an.chokepoints([{ ...shell, lon: 43.25, lat: 13.32, count: 6 }], [], now)[0].name, "Bab el-Mandeb");
assert.deepEqual(src.adviceLevel(["avoid_all_but_essential_travel_to_parts", "avoid_all_travel_to_parts"]).level, 2);
assert.equal(src.adviceLevel([]).level, 0);
assert.equal(src.adviceLevel(["__proto__", "constructor"]).level, 0);
assert.deepEqual(
  src
    .risingTopics(
      [
        { article: "Cuba", views: 288592 },
        { article: "King_(2026_film)", views: 372736 },
        { article: "2026_United_States_attack_on_Cuba", views: 239004 },
        { article: "Main_Page", views: 9e6 },
      ],
      [{ article: "Cuba", views: 8631 }],
    )
    .map(x => x.title),
  ["Cuba", "2026 United States attack on Cuba"],
);
assert.equal(
  src.mergeEvents([
    [
      { id: "bad", cat: "quake", lon: "x", lat: 5, time: now, src: "a" },
      { id: "bad2", cat: "quake", lon: 500, lat: 5, time: now, src: "a" },
      { id: "ok", cat: "quake", lon: 5, lat: 5, time: now, src: "a", title: "y".repeat(9999), sev: 1 },
    ],
  ])[0].title.length,
  300,
);
const st = await import(new URL("core/state.js", site));
for (const junk of [
  null,
  5,
  "x",
  [],
  {
    cats: "all",
    layers: [1, "__proto__"],
    watch: ["<img>", "RU", 5],
    cases: [{ id: "a", title: "<b>", note: "z".repeat(1e5) }, null],
    win: -1,
    section: "constructor",
  },
]) {
  const c = st.clean(junk);
  assert.ok(Array.isArray(c.cats) && Array.isArray(c.layers) && c.win === 72 && c.section === "overview");
  assert.ok(c.watch.every(x => x === "RU"));
  assert.ok(c.cases.every(x => x.note.length <= 4000));
}
{
  // A new layer appears for people with saved settings, and stays off once they've switched it off
  const old = st.clean({ layers: ["events"] });
  assert.deepEqual(old.layers, ["events", "waters"]);
  assert.deepEqual(st.clean({ ...old, layers: ["events"] }).layers, ["events"]);
  assert.ok(st.clean({}).layers.includes("waters") && !st.clean({}).layers.includes("radar"));
}
await assert.rejects(() => net.checkSite("127.0.0.1", () => {}));
await assert.rejects(() => net.checkSite("a b.com/<script>", () => {}));

// Markup safety: feed text can't become markup, and links can't run code.
const H = await import(new URL("core/html.js", site));
const evil = `"><img src=x onerror=alert(1)>'\``;
assert.ok(!/[<>"'`]/.test(H.esc(evil)));
assert.equal(
  H.html`<b aria-pressed="${true}" title="${false}">${true}${false}${null}</b>`.s,
  '<b aria-pressed="true" title="false"></b>',
);
assert.equal(H.html`<b title="${evil}">${[evil, H.html`<i>${evil}</i>`]}</b>`.s.match(/<[a-z/]/g).length, 4);
for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "//evil", "", null])
  assert.equal(H.url(bad), "#", String(bad));
assert.equal(H.url("https://a.com/x?y=1"), "https://a.com/x?y=1");
assert.throws(() => H.render({}, "<b>plain string</b>"));
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(f =>
      f.name === "vendor"
        ? []
        : f.isDirectory()
          ? walk(new URL(f.name + "/", d))
          : f.name.endsWith(".js")
            ? [new URL(f.name, d)]
            : [],
    );
for (const f of walk(site)) {
  const code = fs.readFileSync(f, "utf8");
  const name = f.pathname.split("/site/")[1];
  if (name !== "core/html.js")
    assert.ok(
      !/innerHTML|DOMParser|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|setHTML\(/.test(code),
      name + " writes markup without going through render()",
    );
  for (const m of code.matchAll(/(?:href|src)="\$\{([^}]{0,40})/g))
    assert.ok(/^(url\(|HOME)/.test(m[1]), `${name}: link target isn't checked: ${m[1]}`);
}

// Bundled code must be exactly what was reviewed, and every feed's host must be on the page's allow list.
const { createHash } = await import("node:crypto");
for (const l of fs.readFileSync(new URL("vendor/SHA256SUMS", site), "utf8").trim().split("\n")) {
  const [sum, name] = l.split("  ");
  assert.equal(
    createHash("sha256")
      .update(fs.readFileSync(new URL("vendor/" + name, site)))
      .digest("hex"),
    sum,
    name + " has changed",
  );
}
const page = fs.readFileSync(new URL("index.html", site), "utf8");
const csp = page.match(/Content-Security-Policy"\s+content="([^"]+)"/)[1];
const cfg = await import(new URL("config.js", site));
assert.ok(
  /default-src 'none'/.test(csp) && /script-src 'self';/.test(csp) && /require-trusted-types-for 'script'/.test(csp),
);
assert.ok(!/<script(?![^>]*src=)/.test(page) && !/\son\w+=/.test(page), "no inline script");
const allowed = csp.match(/connect-src ([^;]+)/)[1].split(" ");
const ok = u => {
  const { protocol, hostname, pathname } = new URL(u);
  return allowed.some(a => {
    const m = a.match(/^(\w+:)\/\/(\*\.)?([^/]+)(\/.*)?$/); // an entry can be limited to one folder
    return (
      m &&
      m[1] === protocol &&
      pathname.startsWith(m[4] || "/") &&
      (m[2] ? hostname.endsWith("." + m[3]) : hostname === m[3])
    );
  });
};
for (const c of cfg.CLOUDS) for (const r of c.regions) assert.ok(ok(c.url(r.id)), r.id);
for (const u of Object.values(cfg.SERVICES)) assert.ok(ok(u), u);
const { ctry: known } = await import("../site/core/geo.js");
for (const [at, who] of Object.entries(cfg.PAPERS)) {
  assert.ok(ok(`https://${at}/wp-json/wp/v2/posts`), at);
  assert.match(who, /^[A-Z]{2} \S/, at);
  if (known.size) assert.ok(known.has(who.slice(0, 2)), who);
}
for (const at of cfg.WORLDLY) assert.ok(cfg.PAPERS[at], at);
const { reached, wanted } = await import("../scripts/page.mjs");
assert.equal(wanted(page), page, "index.html is out of date. Run npm run page");
for (const f of reached().filter(f => /^(feeds\/|ui\/map)/.test(f)))
  for (const m of fs
    .readFileSync(new URL(f, site), "utf8")
    .matchAll(
      /(?:getJSON|getText|fetch|WebSocket|IODA =|GIBS =|GOV =|BSKY =)\(?\s*["'`]((?:https|wss):\/\/[a-z0-9.$ {}+%()/_-]+)/gi,
    )) {
    if (/^\w+:\/\/\$/.test(m[1])) continue; // the address comes from a list in config.js, checked above
    const u = m[1].replace(/\$\{[^}]*\}/g, "1");
    assert.ok(ok(u), `${f}: ${u} isn't on the allow list`);
  }

// The outage server drops requests at random. A failed lookup must never lose the whole feed.
const files = globalThis.fetch;
const s = Math.floor(now / 1000);
const calls = {};
const alert = (type, code, name, value) => ({
  entity: { type, code, name },
  datasource: "ping-slash24",
  time: s - 7200,
  level: "critical",
  value,
  historyValue: 165,
});
globalThis.fetch = async u => {
  calls[u] = (calls[u] || 0) + 1;
  if (!u.includes("ioda")) return files(u);
  if (u.includes("entities/query") || calls[u] === 1) throw new TypeError("Failed to fetch");
  return Response.json({
    data: u.includes("entityType=region")
      ? [alert("region", "4486", "Táchira", 125), alert("region", "9", "Nowhere at all", 100)]
      : [alert("country", "VE", "Venezuela", 100)],
  });
};
const found = (await net.ioda()).map(d => d.name).sort();
assert.deepEqual(found, ["Táchira, Venezuela", "Venezuela"]);
// A feed that never says how much it's sending is still cut off, and ordinary replies split mid-character still read correctly.
{
  const real = globalThis.fetch;
  const chunk = new Uint8Array(1e6).fill(32);
  let sent = 0;
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        pull(c) {
          sent++;
          c.enqueue(chunk);
        },
      }),
    );
  await assert.rejects(src.getJSON("https://example.org/endless"), /far too much/);
  assert.ok(sent < 30, "stopped early");
  const b = new TextEncoder().encode('{"a":"Bogotá"}');
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(b.slice(0, 12));
          c.enqueue(b.slice(12));
          c.close();
        },
      }),
    );
  assert.equal((await src.getJSON("https://example.org/split")).a, "Bogotá");
  globalThis.fetch = real;
}

// Digest styles stay inside the digest. One of them once stretched the feed light in the header.
{
  const own = fs.readFileSync(new URL("css/digest.css", site), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const loose = [...own.matchAll(/([^{}]+)\{/g)]
    .flatMap(m => m[1].split(","))
    .map(x => x.trim())
    .filter(x => x && !/^(@|\(|\.digest|\.wide|\.nav)/.test(x));
  assert.deepEqual(loose, []);
}
// Every stylesheet is loaded, and every one loaded exists.
{
  const loaded = [...page.matchAll(/href="css\/([\w-]+\.css)"/g)].map(m => m[1]);
  assert.deepEqual([...loaded].sort(), fs.readdirSync(new URL("css", site)).sort());
}
// No two files import each other, directly or in a longer loop.
{
  const files = fs.readdirSync(site, { recursive: true }).filter(f => f.endsWith(".js") && !f.startsWith("vendor"));
  const uses = Object.fromEntries(
    files.map(f => [
      f,
      [...fs.readFileSync(new URL(f, site), "utf8").matchAll(/from "(\.[^"]+\.js)"/g)].map(m =>
        new URL(m[1], new URL(f, site)).pathname.slice(site.pathname.length),
      ),
    ]),
  );
  const done = new Set();
  const walk = (f, path) => {
    assert.ok(!path.includes(f), "import loop: " + [...path.slice(path.indexOf(f)), f].join(" > "));
    if (done.has(f)) return;
    uses[f].forEach(g => walk(g, [...path, f]));
    done.add(f);
  };
  files.forEach(f => walk(f, []));
}
// A feed that failed once is asked again soon. One that keeps failing is left alone for longer and longer.
{
  const { wait } = await import(new URL("core/state.js", site));
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 9, 50].map(n => wait(300, n)),
    [300, 40, 80, 160, 300, 600, 900, 1800, 1800],
  );
  assert.equal(wait(60, 1), 40);
  assert.equal(wait(21600, 50), 21600, "a slow feed never gets faster by failing");
}
// Ratings fall as an attack gets older, but the site must never sound as if the people in it matter less (Kyle, 29 December 2026).
for (const d of ["ui", "ui/pages", "ui/sections", "intel"])
  for (const f of fs.readdirSync(new URL(d + "/", site)).filter(f => f.endsWith(".js"))) {
    const cold = /count(?:s|ing)? for less|smaller ones?\b|thing is worth|ordinary strikes?/i.exec(
      fs.readFileSync(new URL(`${d}/${f}`, site), "utf8").replace(/^\s*(\/\/|\/?\*).*$/gm, ""),
    );
    assert.equal(cold, null, `${d}/${f} says "${cold}", which can read as if deaths matter less`);
  }
console.log("All checks passed");
