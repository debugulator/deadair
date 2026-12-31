// Checks for breaking stories, social trends, provider status pages, and the Project 2025 goals that count as warning signs.
// Run: node tests/news.mjs
import assert from "node:assert";
import fs from "node:fs";

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
const geo = await import("../site/core/geo.js");
const load = async (...files) => Object.assign({}, ...(await Promise.all(files.map(f => import("../site/" + f)))));
const src = await load("feeds/http.js", "feeds/social.js", "core/text.js", "intel/merge.js");
const net = await load("feeds/network.js", "intel/quiet.js");
const N = await import("../site/intel/stories.js");
const S = await import("../site/intel/status.js");
const home = await import("../site/intel/home.js");
const plan = await import("../site/intel/blueprint.js");
const an = await import("../site/intel/analysis.js");
const R = await import("../site/intel/regional.js");
const A = await import("../site/core/areas.js");
const rules = await import("../site/intel/rules.js");
await geo.loadGeo();
const now = Date.now();
const M = 6e4;
const H = 36e5;
let id = 0;
const post = (outlet, mins, text) =>
  src.report({ text, outlet, time: now - mins * M, url: "https://x.example/" + ++id, live: true });

/* Posts about one event become one story, and different events stay apart */
const day = [
  post("Reuters", 82, "Truck crash kills at least 41 in Nigeria"),
  post("AP", 70, "At least 41 people are dead after a truck collision in Nigeria, police say"),
  post("BBC", 40, "Dozens killed as truck crashes into market in Nigeria"),
  post("Reuters", 87, "German rescuers race to find six in rubble of collapsed building"),
  post(
    "Al Jazeera",
    290,
    "Leverkusen fire department believes 16 people were in the building when it collapsed early on Monday",
  ),
  post(
    "CNN",
    172,
    "The woman shot and killed by a police officer outside a grocery store in rural Oregon was unarmed, investigators say",
  ),
  post(
    "New York Times",
    320,
    "State investigators said the woman was unarmed when a police officer fired at her outside an Oregon grocery store",
  ),
  post("Kyiv Independent", 98, "Russian drone attack kills 4 civilians in Kharkiv Oblast"),
  post("Al Jazeera", 560, "Gunmen kill at least 21 in Nigeria's northwest ahead of election rally"),
  post("Reuters", 230, "Drone attack kills Indian seafarer on vessel near Oman"),
  post("Reuters", 12, "China reports record 99 space launches in 2026"),
  post("The Guardian", 50, "The best year: there's nothing so ex as an ex-MP | Chris Mullin"),
  post("Reuters", 60, "COMMENTARY: Which key trends will define energy markets in 2027?"),
  post("AP", 22, "Steele Ventners scored 16 points and Washington beat Cornell"),
];
const find = (l, re) => l.find(s => s.items.some(i => re.test(i.text)));
let l = N.stories(day, { now });
const truck = find(l, /41 in Nigeria/);
assert.equal(truck.outlets.length, 3, truck.items.map(i => i.text).join(" / "));
assert.ok(!truck.items.some(i => /Gunmen/.test(i.text)), "a shooting in the same country is another story");
assert.equal(find(l, /Leverkusen/).outlets.length, 2);
assert.equal(find(l, /unarmed/).outlets.length, 2);
assert.equal(N.standing(truck).text, "3 newsrooms");
assert.equal(truck.title, "Truck crash kills at least 41 in Nigeria");
assert.equal(truck.place.cc, "NG");
const lone = find(l, /Kharkiv/);
assert.equal(N.standing(lone).text, "Only Kyiv Independent so far");
assert.equal(N.standing(lone).level, 0);
for (const re of [/Chris Mullin/, /COMMENTARY/, /Cornell/, /space launches/])
  assert.ok(!find(l, re), re + " isn't breaking news");

/* Headlines from 29 December 2026: what belongs in Breaking and what doesn't */
const rooms6 = t => ["Reuters", "AP", "CNN", "NPR", "Politico", "NBC News"].map((o, i) => post(o, 20 + i * 9, t));
const pair = (a, b, m = 60) => [post("Reuters", m, a), post("CNN", m + 30, b || a)];
const real = [
  ...[
    "India's high FX hedging costs weigh on overseas borrowing, foreign inflows",
    "Lions safety Brian Branch exits game with back injury, concussion",
    "Bill Gates founds new global nonprofit, donates $10B",
    "Wrestling, fake facts and an egg-laying Santa. The Onion Holiday Bowl makes sports fun again",
    "Killers guitarist will undergo heart surgery, according to his wife",
    "DNA evidence from the 1970 killing of a 15-year-old girl in Colorado led to a man's arrest in the case that had gone cold for 56 years.",
    "Explore the Reuters graphics team's 2026 in maps, charts and visual stories, from finance and football to fires and floods.",
    "Trump signs law to boost retirement benefits for combat-injured veterans",
    "Wife of Mexican soccer star Julián Quiñones, Ana Gabriela Amato, dies",
    "Nurses at three hospitals vote to strike over pay",
  ].flatMap(t => pair(t)),
  ...pair(
    "Six people were shot in what is believed to be a targeted attack at a Sikh temple in California's San Joaquin Valley, authorities say.",
  ),
  ...pair("Trump says U.S. has 'total control' of Hormuz as Iran questions Washington's commitment to talks"),
  ...pair(
    "Several dead as powerful storm hits East Coast with rain and snow",
    "More than 2,000 flights today have been delayed or canceled as a ferocious nor'easter batters the East Coast. Follow live updates.",
  ),
  post("NPR", 20, "Powerful nor'easter hits East Coast, at least five dead"),
];
l = N.stories(real, { now });
assert.deepEqual(
  l.map(s => s.items[0].text.match(/Sikh|Hormuz|East Coast/)?.[0]).sort(),
  ["East Coast", "Hormuz", "Sikh"],
  l.map(s => s.title).join(" / "),
);
assert.equal(find(l, /East Coast/).outlets.length, 3);
assert.match(find(l, /Sikh/).place.name, /California/);
{
  const m = N.stories(
    [...real, post("AP", 30, "Powerful storm hits California, rain and snow batter the coast east of Fresno")],
    { now },
  );
  const { place } = find(m, /East Coast/);
  assert.equal(place.cc, "US");
  assert.ok(!place.name.includes(","), place.name);
}
assert.equal(
  N.tidy(
    "BYD’s ability to sell an EV for less than $10,000 rests on a strategy that brings production of almost everything in-house. Its expansion into manufacturing in Europe will test it. 📷: A Person/Agency",
  ).endsWith("in-house."),
  true,
);
assert.ok(N.grave("Strikes hit Havana") && !N.grave("Company strikes a deal"));

/* How bad and how sure are separate questions */
const I = await import("../site/intel/incidents.js");
const Name = await import("../site/intel/naming.js");
const at = (outlet, mins, text, o) => ({
  ...src.report({ text, outlet, time: now - mins * M, url: "https://x.example/" + ++id, live: true }),
  ...o,
});
const score = (l, wars = {}) =>
  Object.fromEntries(
    an
      .rate({ events: I.groupReports(l), quiet: [], wars, markets: [], reports: { wiki: [], news: [] } }, now)
      .map(r => [r.cc, r.score]),
  );
const cubaNews = [
  at("Reuters", 300, "US launches airstrikes on Havana, Cuba"),
  at("AP", 290, "U.S. strikes hit a naval shipyard in Havana, Cuba"),
  at("CNN", 280, "American missiles strike Cuba, officials say"),
  at("BBC", 200, "US strikes on Cuba leave Havana in darkness"),
];
const loud = [
  ...cubaNews,
  ...Array.from({ length: 40 }, (_, i) =>
    at("Outlet " + (i % 12), 10 + i * 5, `US strikes on Cuba: update number ${i}`),
  ),
];
assert.equal(
  I.incidents(loud).length,
  1,
  I.incidents(loud)
    .map(x => x.items[0].text)
    .join(" / "),
);
assert.deepEqual(score(loud), score(cubaNews), "forty more headlines about one attack add nothing");
assert.ok(score(cubaNews).CU >= 18);
assert.ok(score(cubaNews.slice(0, 1)).CU < score(cubaNews).CU, "one source counts for less than several");
assert.ok(score(cubaNews, { CU: { tier: 2 } }).CU - 20 < 8, "in a war already counted, it's an ordinary strike");
{
  const kyiv = d => [
    at("Reuters", 60, `Russian missile strike kills ${d} in Kyiv, Ukraine`),
    at("AP", 50, `${d} people killed in Russian missile strike on Kyiv, Ukraine`),
    at("CNN", 40, `Russian strike on Kyiv kills ${d}`),
  ];
  const w = { UA: { tier: 1 } };
  assert.ok(score(kyiv(50), w).UA > score(kyiv(5), w).UA + 4, "deadlier is worse");
  const wide = "Russian drones hit several cities including Kyiv, Ukraine";
  assert.ok(
    score([at("Reuters", 60, wide)], w).UA > score([at("Reuters", 60, "Russian drones hit Kyiv, Ukraine")], w).UA,
    "wider is worse",
  );
}
{
  const two = [
    at("Reuters", 60, "Truck crash kills at least 41 in Nigeria"),
    at("AP", 500, "Gunmen kill 21 in Zamfara, Nigeria"),
    {
      ...at("The Punch", 700, "At least 41 people are killed after a truck crashes near Lapai, Nigeria"),
      via: "Wikipedia",
      live: false,
    },
    {
      ...at("The Punch", 900, "Four occupants are killed after an aircraft crashes near Owerri, Nigeria"),
      via: "Wikipedia",
      live: false,
    },
  ];
  const l = I.incidents(two);
  assert.equal(
    l.length,
    3,
    "the truck headline joins the logged crash and nothing else: " +
      JSON.stringify(two.map(x => [x.kind, x.place?.name, x.deaths, x.talk])),
  );
  assert.deepEqual(I.supporters(l.find(x => x.deaths === 41).items), ["The Punch", "Wikipedia", "Reuters"]);
}
{
  const e = I.groupReports(
    Array.from({ length: 9 }, (_, i) =>
      at("Outlet " + i, 20 + i, `Shots fired in Kampala, Uganda, by gunmen, report ${i}`),
    ),
  );
  assert.equal(e.length, 1);
  assert.equal(e[0].sev, 1, "wide coverage doesn't make a marker serious");
  assert.equal(I.groupReports(cubaNews)[0].sev, 2, "an attack by another country does");
}
{
  const d = I.describe(
    [
      at("A", 9, "Blast kills 300 in Lagos, Nigeria"),
      at("B", 8, "Blast kills 12 in Lagos, Nigeria"),
      at("C", 7, "Lagos blast kills 11, Nigeria police say"),
    ],
    "incident",
  );
  assert.equal(d.deaths, 12, "one newsroom alone can't set the toll");
  assert.equal(d.type, "blast");
  assert.equal(I.backing(d), "3 sources");
  assert.equal(I.backing(I.describe([cubaNews[0]], "conflict")), "only Reuters so far");
  assert.match(Name.naming(I.describe(cubaNews, "conflict"), "Havana, Cuba"), /^Attack by the United States in Havana/);
}
{
  const t = "Police open fire on protesters in Dhaka, Bangladesh";
  const one = home.pressure([at("Reuters", 60, t)], [], now)[0];
  const many = home.pressure(
    Array.from({ length: 9 }, (_, i) => at("Outlet " + i, 60 + i, t + ", report " + i)),
    [],
    now,
  )[0];
  assert.equal(many.weight.force, 1, "nine reports of one event are one event");
  assert.equal(many.points, 4);
  assert.equal(one.points, 2);
}

{
  const wiki = (mins, text, o) => ({ ...at("CNN", mins, text, o), kind: "conflict", via: "Wikipedia", live: false });
  const l = I.incidents([
    wiki(300, "The United States launches an attack on Havana Harbor in Havana, Cuba"),
    wiki(200, "American Airlines and Delta Air Lines cancel flights to Cuba following the U.S. strikes"),
    at("AP", 100, "Trump warns of another attack on Cuba if it retaliates"),
    at("CNN", 1000, "Explosions as US strikes Cuba"),
  ]);
  assert.equal(
    l.filter(x => x.cat === "conflict").length,
    1,
    "flights cancelled after an attack aren't another attack: " + l.map(x => x.items[0].text).join(" / "),
  );
}
{
  const l = I.incidents([
    at("Reuters", 2000, "Russian drone attack hits Kharkiv, Ukraine"),
    at("Reuters", 100, "Second Russian drone attack hits Kharkiv, Ukraine"),
  ]);
  assert.equal(l.length, 2, "a second attack is a second event");
}
assert.equal(
  I.groupReports([at("Reuters", 60, "Ukrainian drones attack a plant in Rostov-on-Don, Russia")], {
    RU: { tier: 1 },
  })[0].sev,
  1,
  "one more strike in a war isn't grave without deaths",
);
{
  const e = at("AP", 60, "Wyoming governor declares state of emergency after cyberattacks on state agencies");
  assert.match(Name.naming(I.describe([e], "incident"), "Wyoming, United States"), /^State of emergency in Wyoming/);
}

/* Mistakes seen live on 29 December 2026 */
assert.equal(
  home.sign(
    "Wyoming Gov. Mark Gordon (R) on Monday declared a state of emergency and deployed the National Guard following a string of cyberattacks affecting state agencies",
  ),
  null,
  "an emergency over hacking isn't a power grab",
);
assert.equal(
  home.sign(
    "The Iraqi Counter Terrorism Service seizes 181 drones at a warehouse in Baghdad, amid a crackdown on Kata'ib Hezbollah and other militias",
  ),
  null,
);
for (const t of [
  "President Vladimir Putin expressed Russia's “firm solidarity” with Cuban leader Miguel Diaz-Canel in talks a day after US military strikes",
  "Misinformation quickly circulates online in hours after US attack on Cuba",
  "A Russian court has fined a satirical blogger for two posts about Ukrainian drone attacks on Moscow",
])
  assert.ok(src.report({ text: t, outlet: "X", time: now, live: true }).talk, "reaction, not fighting: " + t);
assert.ok(
  !src.report({
    text: "Ukrainian drones attack a helicopter plant in Rostov-on-Don, Russia",
    outlet: "X",
    time: now,
    live: true,
  }).talk,
);
assert.ok(
  src.foreign(
    "Les prix de certains paquets de cigarettes, notamment les marques premium, vont augmenter dans les prochains mois",
  ),
);
assert.ok(!src.foreign("Protesters in Le Mans and La Paz call for elections as des Moines votes"));
{
  const m = N.stories(
    [
      ...rooms6("There is a new four-legged member of Pope Leo XIV's household."),
      ...rooms6("Google says attacker stole code of two Gemini AI models in data breach"),
      post("Reuters", 30, "Finance, football, fires and floods kept our graphics desk busy this year."),
    ],
    { now },
  );
  assert.deepEqual(
    m.map(s => /Google/.test(s.title)),
    [true],
    m.map(s => s.title).join(" / "),
  );
}

/* Local newsrooms' own sites */
{
  const { parsePaper, words } = await import("../site/feeds/papers.js");
  assert.equal(
    words("Syria&#8217;s <em>&#8220;No Camps&#8221;</em> plan &amp; what&nbsp;next &#xe9; &bogus;"),
    "Syria’s “No Camps” plan & what next é &bogus;",
  );
  const at = Date.UTC(2026, 11, 30, 3);
  const post = (title, o) => ({
    date_gmt: "2026-12-30T01:00:00",
    link: "https://eyeradio.org/x/",
    title: { rendered: title },
    ...o,
  });
  const got = parsePaper(
    [
      post("120 killed in four days of violence in Jonglei state"),
      post("Dated next week, so not a real headline", { date_gmt: "2027-01-06T01:00:00" }),
      post("From last month, so it isn't news any more", { date_gmt: "2026-11-30T01:00:00" }),
      post("Links to somebody else's site instead", { link: "https://example.com/x" }),
      post("Not even a safe kind of address", { link: "javascript:alert(1)" }),
      { title: "wrong shape" },
      null,
    ],
    "eyeradio.org",
    at,
  );
  assert.deepEqual(
    got.map(r => [r.outlet, r.home, r.url]),
    [["Eye Radio", "SS", "https://eyeradio.org/x/"]],
  );
  assert.deepEqual(parsePaper({ code: "rest_forbidden" }, "eyeradio.org", at), []);
}

/* A place many newsrooms cover at once becomes one rolling story, and one busy newsroom can't cause that */
const rooms = ["Reuters", "AP", "CNN", "NPR", "Politico", "NBC News", "Al Jazeera", "New York Times"];
const cuba = [
  "US launches strikes on Cuba",
  "Cuba cuts diplomatic ties with the US",
  "Airlines halt flights to Cuba after strikes",
  "World leaders condemn strikes on Cuba",
  "Protests in Havana after the attack",
];
const storm = [
  ...day,
  ...rooms.flatMap((o, i) =>
    cuba
      .slice(0, 3 + (i % 3))
      .map((t, j) =>
        post(o, 30 + i * 9 + j * 41, `${t}, ${["officials say", "witnesses say", "sources tell us"][j % 3]}`),
      ),
  ),
];
l = N.stories(storm, {
  now,
  shared: [{ title: "US strikes Cuba", url: "https://a.example", outlet: "A", accounts: 160 }],
});
assert.equal(l[0].rolling, "CU");
assert.equal(l[0].outlets.length, 8);
assert.equal(l[0].sharers, 160);
assert.equal(l.filter(s => s.items.some(i => /Cuba/.test(i.text))).length, 1);
assert.ok(find(l, /41 in Nigeria/), "other stories survive a huge one");
{
  const busy = (cc, lines) =>
    rooms.flatMap((o, i) => [0, 1, 2].map(j => post(o, 20 + i * 11 + j * 50, lines[(i + j) % lines.length])));
  const m = N.stories(
    [
      ...busy("CN", [
        "China reports record 99 space launches",
        "China's exports climb again",
        "China opens new rail line",
        "Chinese carmakers expand in Europe",
      ]),
      ...busy("UA", [
        "Russia's manufacturing grows as Ukraine war drags on - PMI",
        "Russian drones kill four in Ukraine's Kharkiv",
        "Missile strike on Ukraine's Odesa port",
        "Ukraine says it shot down 90 drones",
      ]),
    ],
    { now },
  );
  assert.ok(!m.some(s => s.rolling === "CN"), "a busy country isn't breaking news by itself");
  const ua = m.find(s => s.rolling);
  assert.equal(ua.rolling, "UA");
  assert.doesNotMatch(ua.title, /manufacturing/);
}
{
  const m = N.stories(
    [
      ...storm,
      post(
        "Washington Post",
        60,
        "Officials say witnesses described strikes after the attack, and airlines halt flights",
      ),
    ],
    { now },
  );
  assert.ok(
    m[0].items.some(i => /described strikes/.test(i.text)),
    "a post that doesn't name the place still joins",
  );
}
assert.ok(
  !N.stories(
    [
      ...day,
      ...Array.from({ length: 40 }, (_, i) =>
        post(
          "Kyiv Independent",
          i * 9,
          `Ukraine update number ${i} about ${["energy", "politics", "sport", "culture"][i % 4]} in Ukraine`,
        ),
      ),
    ],
    { now },
  ).some(s => s.rolling === "UA"),
);
assert.equal(N.breaking([{ outlets: rooms, first: now - H, last: now }], now).length, 1);
{
  const st = (mins, urgent = true) => [
    {
      outlets: rooms.slice(0, 4),
      first: now - 2 * H,
      last: now - 6e4,
      urgent,
      items: rooms.slice(0, 4).map((outlet, i) => ({ outlet, time: i === 3 ? now - mins * 6e4 : now - 2 * H })),
    },
  ];
  assert.ok(N.lit(st(20), now), "the logo lights up when a fourth newsroom joins");
  assert.ok(!N.lit(st(61), now), "and goes dark an hour later");
  assert.ok(!N.lit(st(20, false), now), "only for urgent stories");
}
assert.equal(N.breaking([{ outlets: rooms, first: now - 5 * H, last: now }], now).length, 0);
assert.equal(N.breaking([{ outlets: ["AP"], first: now, last: now }], now).length, 0);
assert.equal(N.tidy("China opposes US action reut.rs/4fV2Lj1"), "China opposes US action");
assert.equal(N.tidy("Cuba cuts ties – live"), "Cuba cuts ties");
assert.equal(N.standing({ outlets: ["A", "B"], items: [1, 2, 3], claims: 2 }).level, 1);
assert.deepEqual(N.stories([], { now }), []);
{
  const many = Array.from({ length: 1300 }, (_, i) =>
    post(
      rooms[i % 8],
      i,
      `${["Fire", "Flood", "Crash", "Strike", "Vote"][i % 5]} ${["alpha", "bravo", "delta", "gamma", "sigma", "omega", "kappa"][i % 7]}${i % 90} hits ${["Peru", "Chad", "Laos", "Fiji", "Mali"][i % 5]} town ${i % 200}`,
    ),
  );
  const t = performance.now();
  N.stories(many, { now });
  assert.ok(performance.now() - t < 2500, "grouping a full day stays quick");
}

/* What people are sharing */
assert.deepEqual(
  src.parseShared([
    { title: "A", url: "https://a.example/x", history: [{ accounts: "2" }, { accounts: "3" }, { accounts: "90" }] },
    { title: "B", url: "javascript:alert(1)" },
    { title: "Vieux", url: "https://b.example", language: "fr" },
    { title: "Old", url: "https://c.example", published_at: "2020-01-01" },
  ]),
  [{ title: "A", url: "https://a.example/x", outlet: "a.example", accounts: 5 }],
);
assert.deepEqual(
  src
    .parseTrends([
      { displayName: "T", link: "/profile/did:plc:a/feed/b", category: "politics", startedAt: "2026-12-29T00:00:00Z" },
      { displayName: "S", link: "/profile/did:plc:a/feed/b", category: "sports" },
      { displayName: "X", link: "https://evil.example" },
    ])
    .map(t => t.url),
  ["https://bsky.app/profile/did:plc:a/feed/b"],
);
assert.deepEqual(src.parseShared(null), []);
assert.deepEqual(src.parseTrends({}), []);

/* What providers say about themselves */
const item = (title, tag, t) =>
  `<item><title><![CDATA[${title}]]></title><guid isPermaLink="false">https://status.aws.amazon.com/#${tag}_${Math.floor(t / 1000)}</guid></item>`;
const aws = net.parseAws(
  [
    item("Service is operating normally: [Resolved] Metrics", "connect-eu-central-1", now - H),
    item("Service impact: Metrics", "connect-eu-central-1", now - 3 * H),
    item("Service disruption: Increased Error Rates", "multipleservices-me-central-1", now - 9 * H),
    item("Service disruption: Increased Error Rates", "multipleservices-me-central-1", now - 99 * H),
    item("Service impact: Slow launches", "ec2-us-west-2", now - H),
  ].join(""),
);
assert.deepEqual(Object.keys(aws).sort(), ["me-central-1", "us-west-2"], "resolved problems are dropped");
assert.equal(aws["me-central-1"].major, true);
assert.ok(Math.abs(aws["me-central-1"].since - (now - 99 * H)) < 1000);
assert.equal(aws["us-west-2"].text, "Slow launches");
assert.deepEqual(net.parseAws("<html>"), {});
assert.deepEqual(
  net.parseOracle({
    regionHealthReports: [
      { regionCanonicalName: "a", serviceHealthReports: [{ serviceStatus: "NormalPerformance" }] },
      {
        regionCanonicalName: "b",
        serviceHealthReports: [{ serviceStatus: "ServiceDegradation", serviceName: "Compute" }],
      },
    ],
  }).b.text,
  "1 service affected, including Compute",
);
const official = { aws: { readable: true, regions: aws }, azure: { readable: false, regions: {} } };
const row = (code, state, o) => ({ id: "aws:" + code, provider: "aws", net: "AWS", name: code, code, state, ...o });
assert.equal(S.compare(row("me-central-1", "ok"), official).kind, "clash", "they say broken, it answers");
assert.equal(S.compare(row("eu-west-1", "down"), official).kind, "clash", "they say fine, it doesn't answer");
assert.equal(S.compare(row("me-central-1", "down"), official).kind, "agree");
assert.equal(S.compare(row("us-west-2", "ok"), official).kind, "note");
assert.equal(S.compare(row("eu-west-1", "ok"), official).kind, "agree");
assert.equal(S.compare({ provider: "azure", net: "Azure", code: "x", state: "down" }, official).kind, "unchecked");
assert.equal(S.compare(row("x", "unknown"), official), null, "a bad connection here proves nothing");
assert.equal(S.compare(row("x", "ok"), {}), null);
const drop = { whole: true, drop: 0.4, cc: "VE", says: "40% of its networks stopped answering pings", since: now - H };
const c = S.clashes(
  {
    regions: [row("eu-west-1", "down"), row("me-central-1", "ok")],
    pops: [{ id: "cf:CCS", cc: "VE", state: "ok", name: "Caracas" }],
    drops: [drop],
    official,
  },
  geo.ctry.get.bind(geo.ctry) && (cc => geo.ctry.get(cc).name),
  now,
);
assert.deepEqual(
  c.map(x => x.id),
  ["node:aws:eu-west-1", "country:VE", "node:aws:me-central-1"],
);
assert.equal(
  S.clashes({ pops: [{ cc: "VE", state: "down", since: now, posted: {} }], drops: [drop] }).length,
  0,
  "Cloudflare agrees something is wrong",
);

/* Project 2025 goals that fit the warning signs */
const goal = (k, status, date = "2025-03-01") => [k + "0000000000", "Agency", "Goal " + k, status, date, [], 0];
const bp = {
  goals: [
    goal("2d460b19", 2),
    goal("9e7cc183", 2),
    goal("c14c64d6", 1, ""),
    goal("3ee75d7d", 0, ""),
    goal("24fbafc4", 2),
  ],
  subjects: [],
  updated: "2026-11-30",
};
const last = plan.lasting(bp);
assert.deepEqual(
  last.map(x => [x.k, x.weight]),
  [
    ["silence", 1],
    ["grip", 1],
    ["grip", 0.5],
  ],
  "goals not started and ordinary policy don't count",
);
assert.ok(Object.values(plan.MATCH).every(k => k in home.SIGNS));
assert.equal(rules.signPoints(0), 0);
assert.equal(rules.signPoints(0.5), 4);
assert.equal(rules.signPoints(1), 4);
assert.equal(rules.signPoints(20), 7);
const base = { events: [], quiet: [], wars: {}, markets: [], reports: { wiki: [], news: [] } };
const us = an.rate({ ...base, blueprint: bp }, now).find(r => r.cc === "US");
const part = us.parts.find(p => p.key === "home");
assert.equal(part.pts, 9);
assert.deepEqual(part.why, [
  "Tightening grip on power, from 2 Project 2025 goals",
  "Silencing, from 1 Project 2025 goal",
]);
assert.equal(us.change, 0, "a lasting policy isn't a rise");
assert.equal(an.rate(base, now).length, 0);
const p = home.pressure([], [], now, 14, false, last)[0];
assert.equal(p.last, 0);
assert.equal(p.n, 0);
assert.equal(p.lasting, 3);

/* Warning signs in one state */
await A.loadAreas();
const rep = (text, name, cc, lon, lat, o) => ({
  text,
  kind: "civic",
  time: now - H,
  place: { name, cc, lon, lat, ...o },
});
const regional = R.rateRegions(
  {
    ...base,
    reports: {
      news: [],
      wiki: [
        rep("Federal agents shot at protesters in Portland", "Portland, United States", "US", -122.68, 45.52),
        rep("Police fire tear gas at protesters in Portland", "Portland, United States", "US", -122.68, 45.52),
        rep("The president purges the army", "Washington, United States", "US", -77, 38.9),
        rep("Journalists arrested across the country", "Iran", "IR", 53, 32, { rough: true }),
      ],
    },
  },
  now,
);
assert.deepEqual(
  regional.map(r => r.name),
  ["Oregon"],
  "only signs tied to a place, and never national power moves",
);
assert.equal(regional[0].parts[0].key, "home");
assert.equal(
  regional[0].parts[0].pts,
  2,
  "two reports of one event, with no named source, are one weakly supported event",
);

/* States of emergency, from headlines seen on 29 December 2026 */
const E = await load("feeds/emergencies.js", "feeds/context.js");
const DAYS = 864e5;
const art = (days, source, title, o) => ({
  title,
  source,
  time: now - days * DAYS,
  url: "https://x.example/" + ++id,
  text: "",
  about: "",
  ...o,
});
for (const [title, want] of [
  ["Maryland declares state of emergency as cyber-attacks affect government websites across US", "MD false cyber"],
  ["Missouri governor declares state of emergency over escalating cyber threats", "MO false cyber"],
  ["Kansas declares state of disaster emergency after cyberattack on Department of Labor", "KS false cyber"],
  ["Kansas Joins Missouri, Maryland in State of Emergency Over Cyberattacks", "KS false cyber"],
  ["Wyoming governor declares state of emergency after cyberattacks on state agencies", "WY false cyber"],
  ["Arkansas governor declares state of emergency after tornado tears through Siloam Springs", "AR false tornado"],
  ["NJ Governor Mikie Sherrill declares State of Emergency ahead of Christmas Eve storm", "NJ false storm"],
  ["Gov. Kemp declares a state of emergency after storms flood Georgia counties", "GA false storm"],
  ["Nunavut declares state of emergency in Rankin Inlet over power outages", "NU false outage"],
  ["Marcel Colomb First Nation in Manitoba declares state of emergency over water", "MB true water"],
  ["New Jersey lifts state of emergency after nor’easter brings heavy rain, flooding", "NJ false storm ends"],
  ["What the President Could Do If He Declares a State of Emergency", null],
  ["Relentless blackouts hit US Virgin Islands as residents demand emergency declaration", null],
  ["Vancouver drug users' rally calls for an 'end to this farce' 10 years into state of emergency | CBC News", null],
  ["What Happens When a Governor Declares a State of Emergency?", null],
  [
    "AMC calls on Canada to take immediate action as Marcel Colomb First Nation declares state of emergency over drinking water",
    null,
  ],
  ["Peru declares state of emergency over crime", null],
  ["Powerful storms threaten Christmas travel; NJ declares state of emergency", "NJ false storm"],
  ["New Jersey declares state of emergency across all 21 counties ahead of nor’easter", "NJ false storm"],
  ["Pulaski County, Arkansas declares state of emergency after flooding", "AR true flood"],
]) {
  const d = E.readDeclaration({ title });
  assert.equal(d && [d.st.code, d.local, d.cause[0]].concat(d.ends ? "ends" : []).join(" "), want, title);
}
const known = [
  art(
    18,
    "theguardian.com",
    "Maryland declares state of emergency as cyber-attacks affect government websites across US",
  ),
  art(16, "npr.org", "Maryland declares state of emergency amid payroll and benefits cybersecurity concern"),
  art(14, "kcur.org", "Missouri governor declares state of emergency over escalating cyber threats", {
    about: "The executive order, which remains in effect through March 31, authorizes new security work.",
  }),
  art(13, "missouriindependent.com", "Missouri governor declares state of emergency over escalating cyber threats"),
  art(7, "ksnt.com", "Kansas declares state of disaster emergency after cyberattack on Department of Labor"),
  art(
    7,
    "kansaspublicradio.org",
    "Gov. Kelly declares state of emergency in response to Kansas unemployment system cyberattack",
  ),
  art(1, "newsnationnow.com", "Wyoming governor declares state of emergency after cyberattacks on state agencies"),
  art(1, "wyomingnews.example", "Wyoming governor readies National Guard under cyberattack state of emergency"),
  art(
    33,
    "nj.gov",
    "New Jersey Governor Sherrill Declares Statewide State of Emergency Ahead of Thanksgiving Nor'easter",
  ),
  art(2, "nj.gov", "New Jersey Declares State of Emergency as Nor'easter nears"),
  art(0.2, "wfmz.com", "New Jersey lifts state of emergency after nor’easter brings heavy rain, flooding"),
  art(3, "someblog.example", "Ohio declares state of emergency over aliens"),
  art(20, "cnn.com", "Arkansas governor declares state of emergency after tornado"),
];
const soe = E.declarations(known, now);
const by = Object.fromEntries(soe.map(o => [o.st.code, o]));
assert.deepEqual(
  Object.keys(by).sort(),
  ["KS", "MD", "MO", "NJ", "WY"],
  "one unknown site isn't enough, and an old storm drops off",
);
assert.ok(by.NJ.ended && !by.MD.ended);
assert.ok(now - by.NJ.since < 3 * DAYS, "the Thanksgiving storm was a separate declaration");
assert.ok(by.MO.until > now + 30 * DAYS, "an end date in the article is used");
assert.equal(soe.filter(o => o.st.code === "MD").length, 1);
const soeEvents = soe.map(o => E.toEvent(o, now));
const ks = soeEvents.find(e => e.declared.code === "KS");
assert.equal(ks.title, "State of emergency in Kansas: cyberattacks");
assert.equal(ks.sev, 2);
assert.ok(ks.ongoing && Math.abs(ks.lon + 98) < 3);
assert.equal(E.toEvent(by.MO, now).facts[2][1].startsWith("In force until"), true);
const calm = { quiet: [], wars: {}, markets: [], reports: { wiki: [], news: [] } };
const merged = src.mergeEvents([
  soeEvents,
  I.groupReports([at("AP", 60, "Wyoming governor declares state of emergency after cyberattacks on state agencies")]),
]);
assert.equal(merged.filter(e => e.declared).length, 5);
assert.equal(
  an.rate({ ...calm, events: merged }, now).find(r => r.cc === "US").score,
  6,
  "four in force, with two sites each, add 1.6 each. The lifted one and its headlines add nothing",
);
const st2 = R.rateRegions({ ...calm, events: merged }, now);
assert.deepEqual(
  st2
    .filter(r => r.score >= 12)
    .map(r => r.name)
    .sort(),
  ["Kansas", "Maryland", "Missouri", "Wyoming"],
);
assert.equal(
  E.article({ embed: { external: { uri: "javascript:alert(1)", title: "Ohio declares state of emergency" } } }),
  null,
);
assert.equal(
  E.article({
    embed: { external: { uri: "https://bit.ly/x", title: "Ohio declares state of emergency" } },
    author: { handle: "someone.bsky.social" },
    indexedAt: new Date().toISOString(),
  }).source,
  "",
  "a shortened link from an ordinary account names no site",
);
{
  const [o] = E.declarations(
    [
      art(4, "ktla.com", "Newsom declares state of emergency at Chiquita Canyon Landfill in California"),
      art(3, "watchers.news", "California declares emergency over underground heat at Chiquita Canyon Landfill"),
      art(3, "f-movie.cyou", "California declares state of emergency over landfill"),
    ],
    now,
  );
  const e = E.toEvent(o, now);
  assert.deepEqual(o.sources, ["ktla.com", "watchers.news"], "throwaway domains aren't sources");
  assert.equal(e.facts[3][1], "ktla.com and 1 more");
  assert.deepEqual(
    e.news.map(n => n.outlet),
    ["ktla.com"],
  );
}
assert.ok(
  E.trusted("governor.kansas.gov") &&
    E.trusted("news.gov.bc.ca") &&
    !E.trusted("mygov.example") &&
    !E.trusted("constructor"),
);
{
  const g = E.group([
    {
      femaDeclarationString: "DR-1-KS",
      disasterNumber: 1,
      declarationType: "DR",
      declarationTitle: "HURRICANE ISAIAS",
      declarationDate: "2026-12-01",
      incidentBeginDate: "2026-10-01",
      incidentEndDate: null,
    },
    {
      femaDeclarationString: "DR-1-KS",
      disasterNumber: 1,
      declarationType: "DR",
      declarationTitle: "HURRICANE ISAIAS",
      declarationDate: "2026-12-01",
      incidentBeginDate: "2026-10-01",
    },
  ]);
  assert.deepEqual(
    [g.length, g[0].areas, g[0].title, g[0].url],
    [1, 2, "Hurricane Isaias", "https://www.fema.gov/disaster/1"],
  );
}
{
  const pal = {
    title: "Spanberger declares a state of emergency after the coastal storm",
    text: "Virginia Gov. Abigail Spanberger declared a state of emergency",
  };
  const d = E.readDeclaration(pal);
  assert.deepEqual([d.st.code, d.local], ["VA", false], "a governor isn't a town");
  const ak = E.readDeclaration({
    title: "Aklavik declares state of emergency over ongoing power outage | CBC News",
    text: "Northwest Territories hamlet",
  });
  assert.deepEqual([ak.st.code, ak.local, ak.who], ["NT", true, "Aklavik"]);
  const nu = E.declarations(
    [
      art(20, "cbc.ca", "Nunavut declares state of emergency in Rankin Inlet over power outages"),
      art(10, "cbc.ca", "Military flies in as Nunavut extends state of emergency"),
    ],
    now,
  );
  assert.equal(nu.length, 1, "an extension isn't a second emergency");
}

/* Travel warnings from three governments */
const V = await import("../scripts/travel.mjs");
const W = await import("../site/intel/travel.js");
const today = new Date(now).toISOString().slice(0, 10);
const older = new Date(now - 20 * DAYS).toISOString().slice(0, 10);
const usList = V.american([
  {
    Title: "Cuba - Level 3: Reconsider Travel",
    Updated: "2026-12-27T19:00:00-05:00",
    Link: "https://travel.state.gov/content/cub.html",
  },
  {
    Title: "Mexico Travel Advisory - Level 2: Exercise Increased Caution",
    Updated: "2026-05-28T20:00:00-04:00",
    Link: "javascript:alert(1)",
  },
  {
    Title: "Gaza - Level 4: Do Not Travel",
    Updated: "2026-10-22T20:00:00-04:00",
    Link: "https://travel.state.gov/g.html",
  },
  {
    Title: "The West Bank - Level 3: Reconsider Travel",
    Updated: "2026-10-22T20:00:00-04:00",
    Link: "https://travel.state.gov/w.html",
  },
  { Title: "Atlantis - Level 1: Exercise Normal Precautions", Updated: "2026-10-22" },
]);
assert.deepEqual(
  [usList.list.CU[0], usList.list.MX, usList.list.PS[0], usList.lost],
  [3, [2, "2026-05-29", "https://travel.state.gov/"], 4, ["Atlantis"]],
);
const caList = V.canadian({
  metadata: { generated: { timestamp: 1796838017 } },
  data: {
    CU: {
      "advisory-state": 2,
      "has-regional-advisory": 0,
      "date-published": { timestamp: 1796137482 },
      eng: { "url-slug": "cuba" },
    },
    MX: {
      "advisory-state": 1,
      "has-regional-advisory": 1,
      "date-published": { timestamp: 1796137482 },
      eng: { "url-slug": "mexico" },
    },
  },
});
assert.deepEqual(
  [caList.made, caList.list.CU, caList.list.MX.slice(0, 2)],
  ["2026-12-09", [2, 0, "2026-12-01", "https://travel.gc.ca/destinations/cuba"], [1, 1]],
);
const three = made => ({
  advice: { CU: { cc: "CU", level: 4, words: ["Avoid all travel"], changed: now, url: "u" } },
  travel: { us: { made: today, list: usList.list }, ca: { made, list: caList.list } },
});
assert.equal(W.average(W.warningsFor("CU", three(today), now)), 8, "10, 7 and 7 average 8");
assert.equal(W.average(W.warningsFor("CU", three(older), now)), 8.5, "an old list is left out");
assert.ok(W.warningsFor("CU", three(older), now).at(-1).old);
const tr = an.rate({ ...calm, events: [], ...three(today) }, now);
assert.equal(tr.find(r => r.cc === "CU").score, 8);
assert.equal(tr.find(r => r.cc === "CU").parts[0].items.length, 3);
assert.throws(() => V.check({ us: { list: {} } }));
/* An explainer never leads a story that has plain news in it, even when it's newest and closest to what everyone is saying */
{
  const told = [
    [
      "BBC News",
      900,
      "At least 20 killed as US airstrikes hit drone sites near Havana, Cuba, officials say after a night of explosions",
    ],
    [
      "CNN",
      880,
      "US airstrikes hit drone sites in Cuba, killing at least 20 near Havana, the Cuban health ministry says",
    ],
    ["Reuters", 2, "Here’s what we know about the US airstrikes on drone sites in Havana, Cuba"],
  ].map(([outlet, mins, text]) => at(outlet, mins, text));
  const [top] = N.stories(told, { now });
  assert.equal(top.outlets.length, 3);
  assert.ok(!top.title.startsWith("Here"), top.title);
}
/* One broken record or listener can't take the rest down with it */
{
  const { D, on, emit } = await import("../site/core/state.js");
  const { think } = await import("../site/intel/pipeline.js");
  const { memo } = await import("../site/core/memo.js");
  const quietly = async run => {
    const real = console.error;
    const said = [];
    console.error = (...x) => said.push(x[0]);
    await run();
    console.error = real;
    return said;
  };
  D.reports.news = [at("Reuters", 30, "At least 12 people killed in airstrike on Kharkiv, officials say")];
  think();
  assert.equal(D.events.length, 1);
  assert.ok(D.ratings.some(r => r.cc === "UA"));
  const rated = D.ratings;
  D.markets = [{ dir: 1, ccs: ["UA"], get p() { throw new Error("broken"); } }]; // prettier-ignore
  D.feeds.usgs = [
    { id: "q", src: "USGS", cat: "quake", sev: 1, title: "Quake", place: "Sea", lon: 0, lat: 0, time: now },
  ];
  const said = await quietly(think);
  assert.ok(said.includes("working out ratings"));
  assert.equal(D.ratings, rated, "the last good ratings stay");
  assert.equal(D.events.length, 2, "and everything else still updates");
  let heard = 0;
  on("test", () => {
    throw new Error("broken");
  });
  on("test", () => heard++);
  await quietly(() => emit("test"));
  assert.equal(heard, 1);
  let runs = 0;
  const f = memo(x => ++runs && x.length, undefined, 2);
  [f("a"), f("a"), f("bb"), f("ccc"), f("a")].forEach(Number);
  assert.equal(runs, 3, "answers are remembered");
  ["d", "e", "f", "g", "bb"].map(f).forEach(Number);
  assert.equal(runs, 8, "and ones that haven't been used for a while are forgotten");
}
/* A page left open for days keeps going */
{
  const { D } = await import("../site/core/state.js");
  const { gather } = await import("../site/feeds/schedule.js");
  D.reports.news = [];
  let told = 0;
  const arrived = gather(() => told++, 20);
  const old = Date.now() - 7 * 864e5 + 50;
  const one = (n, time = Date.now() - n * 1000) => ({ url: "u" + n, time });
  arrived([one(0, old), one(1), one(1), one(2)], false);
  assert.equal(D.reports.news.length, 3, "each headline once");
  await new Promise(f => setTimeout(f, 80));
  arrived([one(3)], true);
  assert.deepEqual(D.reports.news.map(n => n.url), ["u3", "u2", "u1"], "last week's news goes, and the rest is oldest first"); // prettier-ignore
  arrived(Array.from({ length: 30 }, (_, i) => one(i + 4)), false); // prettier-ignore
  assert.equal(D.reports.news.length, 17, "never more than it can hold");
  arrived([one(30)], false);
  assert.equal(D.reports.news.length, 17, "what was let go doesn't come back");
  arrived([one(-1)], true);
  assert.equal(D.reports.news.at(-1).url, "u-1");
  assert.equal(told, 5);

  // The same words under a new link are one headline, but only from the same newsroom
  D.reports.news = [];
  const twice = gather(() => {});
  const say = (outlet, url, text) => ({ outlet, url, text, time: Date.now() });
  const hoax =
    "Japanese man arrested over suspected bomb hoax that prompted partial closure of Kowloon Tong MTR station";
  twice([say("A", "1", hoax), say("A", "2", hoax + " In full: Photo"), say("B", "3", hoax), say("A", "4", "Fire"), say("A", "5", "Fire")]); // prettier-ignore
  assert.deepEqual(
    D.reports.news.map(n => n.url),
    ["1", "3", "4", "5"],
    "reposts are dropped",
  );
}
/* A feed that suddenly has nothing to say, and a calculation that fails, both show up in the feed status */
{
  const { size, fine, HEALTH, D } = await import("../site/core/state.js");
  const known = {};
  for (let i = 0; i < 5; i++) assert.equal(size("x", Array(40).fill(1), known).odd, "");
  assert.match(size("x", [], known).odd, /nothing in it/);
  assert.equal(size("quiet", [], known).odd, "", "one that's often empty is fine");
  assert.deepEqual(size("x", undefined, known), {}, "not every feed counts");
  for (let i = 0; i < 100; i++) size("x", 0, known);
  assert.equal(size("x", 0, known).odd, "", "after hours of it, that's the new normal");
  assert.ok(fine({ state: "good" }) && !fine({ state: "good", odd: "?" }) && !fine({ state: "bad" }));

  const { keep } = await import("../site/intel/pipeline.js");
  const { error } = console;
  console.error = () => {};
  D.trial = 1;
  keep("trial", () => {
    throw new Error("odd record");
  });
  console.error = error;
  assert.deepEqual([D.trial, HEALTH["calc-trial"].state], [1, "bad"], "the old answer stays, and the status says so");
  keep("trial", () => 2);
  assert.deepEqual([D.trial, HEALTH["calc-trial"]], [2, undefined], "until it works again");
}
/* Speed. The slowest step has to stay quick enough for a phone, on a day with thousands of headlines. */
{
  const { stories } = await import("../site/intel/stories.js");
  const { report } = await import("../site/core/text.js");
  const { ctry } = await import("../site/core/geo.js");
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const word = n => [..."bdfglmnprtvz"][n % 12] + [..."aeiou"][n % 5] + [..."klmnprst"][n % 8] + [..."aeiou"][n % 7 % 5] + [..."dgkmnrt"][n % 7] + n.toString(36).replace(/\d/g, "q"); // prettier-ignore
  const lands = [...ctry.values()].map(c => c.name);
  const topics = Array.from({ length: 1500 }, () => [
    lands[Math.floor(rnd() ** 2 * lands.length)],
    ...Array.from({ length: 5 }, () => word(Math.floor(rnd() * 4000))),
  ]);
  const many = Array.from({ length: 3000 }, (_, i) =>
    report({
      text: "Flood " + topics[Math.floor(rnd() ** 1.8 * topics.length)].filter(() => rnd() < 0.8).join(" ") + " update",
      url: "https://x.org/" + i,
      outlet: "Outlet " + Math.floor(rnd() * 60),
      time: now - rnd() * 80e6,
      live: true,
    }),
  );
  stories(many, { now }); // the first time also reads every sentence
  const t = performance.now();
  assert.ok(stories(many, { now }).length > 20);
  const took = performance.now() - t;
  assert.ok(took < 700, `grouping 3,000 headlines took ${Math.round(took)} ms`);
}
/* Busy moments: headlines are grouped once, and again a little later, not on every arrival */
{
  const { D } = await import("../site/core/state.js");
  const { think } = await import("../site/intel/pipeline.js");
  await new Promise(f => setTimeout(f, 1100));
  D.markets = [];
  const say = n => at("Reuters", n, `At least ${n} people killed in airstrike on Kharkiv, officials say`);
  D.reports.news = [say(12)];
  assert.equal(think(), 0);
  D.reports.news = [say(12), say(13)];
  const left = think();
  assert.ok(left > 0 && left <= 1100, "put off, with the time to come back: " + left);
  await new Promise(f => setTimeout(f, left + 20));
  assert.equal(think(), 0);
  assert.equal(D.stories.flatMap(x => x.items).length, 2, "nothing is missed");
}
console.log("All news checks passed");
