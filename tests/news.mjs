// Checks for breaking stories, social trends, provider status pages, and the Project 2025 goals that count as warning signs.
// Run: node tests/news.mjs
import assert from "node:assert";
import fs from "node:fs";

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
const geo = await import("../site/core/geo.js"), src = await import("../site/feeds/sources.js"), net = await import("../site/feeds/network.js"), N = await import("../site/intel/stories.js"), S = await import("../site/intel/status.js"), home = await import("../site/intel/home.js"), plan = await import("../site/intel/blueprint.js"), an = await import("../site/intel/analysis.js"), R = await import("../site/intel/regional.js"), A = await import("../site/core/areas.js"), rules = await import("../site/intel/rules.js");
await geo.loadGeo(); const now = Date.now(), M = 6e4, H = 36e5;
let id = 0; const post = (outlet, mins, text) => src.report({ text, outlet, time: now - mins * M, url: "https://x.example/" + ++id, live: true });

/* Posts about one event become one story, and different events stay apart */
const day = [
  post("Reuters", 82, "Truck crash kills at least 41 in Nigeria"), post("AP", 70, "At least 41 people are dead after a truck collision in Nigeria, police say"), post("BBC", 40, "Dozens killed as truck crashes into market in Nigeria"),
  post("Reuters", 87, "German rescuers race to find six in rubble of collapsed building"), post("Al Jazeera", 290, "Leverkusen fire department believes 16 people were in the building when it collapsed early on Monday"),
  post("CNN", 172, "The woman shot and killed by a police officer outside a grocery store in rural Oregon was unarmed, investigators say"), post("New York Times", 320, "State investigators said the woman was unarmed when a police officer fired at her outside an Oregon grocery store"),
  post("Kyiv Independent", 98, "Russian drone attack kills 4 civilians in Kharkiv Oblast"), post("Al Jazeera", 560, "Gunmen kill at least 21 in Nigeria's northwest ahead of election rally"),
  post("Reuters", 230, "Drone attack kills Indian seafarer on vessel near Oman"), post("Reuters", 12, "China reports record 99 space launches in 2026"),
  post("The Guardian", 50, "The best year: there's nothing so ex as an ex-MP | Chris Mullin"), post("Reuters", 60, "COMMENTARY: Which key trends will define energy markets in 2027?"), post("AP", 22, "Steele Ventners scored 16 points and Washington beat Cornell"),
];
const find = (l, re) => l.find(s => s.items.some(i => re.test(i.text))); let l = N.stories(day, { now });
const truck = find(l, /41 in Nigeria/); assert.equal(truck.outlets.length, 3, truck.items.map(i => i.text).join(" / ")); assert.ok(!truck.items.some(i => /Gunmen/.test(i.text)), "a shooting in the same country is another story");
assert.equal(find(l, /Leverkusen/).outlets.length, 2); assert.equal(find(l, /unarmed/).outlets.length, 2);
assert.equal(N.standing(truck).text, "3 newsrooms"); assert.equal(truck.title, "Truck crash kills at least 41 in Nigeria"); assert.equal(truck.place.cc, "NG");
const lone = find(l, /Kharkiv/); assert.equal(N.standing(lone).text, "Only Kyiv Independent so far"); assert.equal(N.standing(lone).level, 0);
for (const re of [/Chris Mullin/, /COMMENTARY/, /Cornell/, /space launches/]) assert.ok(!find(l, re), re + " isn't breaking news");

/* Headlines from 29 December 2026: what belongs in Breaking and what doesn't */
const rooms6 = t => ["Reuters", "AP", "CNN", "NPR", "Politico", "NBC News"].map((o, i) => post(o, 20 + i * 9, t)), pair = (a, b, m = 60) => [post("Reuters", m, a), post("CNN", m + 30, b || a)], real = [
  ...["India's high FX hedging costs weigh on overseas borrowing, foreign inflows", "Lions safety Brian Branch exits game with back injury, concussion", "Bill Gates founds new global nonprofit, donates $10B", "Wrestling, fake facts and an egg-laying Santa. The Onion Holiday Bowl makes sports fun again", "Killers guitarist will undergo heart surgery, according to his wife", "DNA evidence from the 1970 killing of a 15-year-old girl in Colorado led to a man's arrest in the case that had gone cold for 56 years.", "Explore the Reuters graphics team's 2026 in maps, charts and visual stories, from finance and football to fires and floods.", "Trump signs law to boost retirement benefits for combat-injured veterans", "Wife of Mexican soccer star Julián Quiñones, Ana Gabriela Amato, dies", "Nurses at three hospitals vote to strike over pay"].flatMap(t => pair(t)),
  ...pair("Six people were shot in what is believed to be a targeted attack at a Sikh temple in California's San Joaquin Valley, authorities say."), ...pair("Trump says U.S. has 'total control' of Hormuz as Iran questions Washington's commitment to talks"),
  ...pair("Several dead as powerful storm hits East Coast with rain and snow", "More than 2,000 flights today have been delayed or canceled as a ferocious nor'easter batters the East Coast. Follow live updates."), post("NPR", 20, "Powerful nor'easter hits East Coast, at least five dead"),
]; l = N.stories(real, { now });
assert.deepEqual(l.map(s => s.items[0].text.match(/Sikh|Hormuz|East Coast/)?.[0]).sort(), ["East Coast", "Hormuz", "Sikh"], l.map(s => s.title).join(" / ")); assert.equal(find(l, /East Coast/).outlets.length, 3); assert.match(find(l, /Sikh/).place.name, /California/);
{ const m = N.stories([...real, post("AP", 30, "Powerful storm hits California, rain and snow batter the coast east of Fresno")], { now }); const { place } = find(m, /East Coast/); assert.equal(place.cc, "US"); assert.ok(!place.name.includes(","), place.name); }
assert.equal(N.tidy("BYD’s ability to sell an EV for less than $10,000 rests on a strategy that brings production of almost everything in-house. Its expansion into manufacturing in Europe will test it. 📷: A Person/Agency").endsWith("in-house."), true); assert.ok(N.grave("Strikes hit Havana") && !N.grave("Company strikes a deal"));

/* Mistakes seen live on 29 December 2026 */
assert.equal(home.sign("Wyoming Gov. Mark Gordon (R) on Monday declared a state of emergency and deployed the National Guard following a string of cyberattacks affecting state agencies"), null, "an emergency over hacking isn't a power grab");
assert.equal(home.sign("The Iraqi Counter Terrorism Service seizes 181 drones at a warehouse in Baghdad, amid a crackdown on Kata'ib Hezbollah and other militias"), null);
for (const t of ["President Vladimir Putin expressed Russia's “firm solidarity” with Cuban leader Miguel Diaz-Canel in talks a day after US military strikes", "Misinformation quickly circulates online in hours after US attack on Cuba", "A Russian court has fined a satirical blogger for two posts about Ukrainian drone attacks on Moscow"]) assert.ok(src.report({ text: t, outlet: "X", time: now, live: true }).talk, "reaction, not fighting: " + t);
assert.ok(!src.report({ text: "Ukrainian drones attack a helicopter plant in Rostov-on-Don, Russia", outlet: "X", time: now, live: true }).talk);
assert.ok(src.foreign("Les prix de certains paquets de cigarettes, notamment les marques premium, vont augmenter dans les prochains mois")); assert.ok(!src.foreign("Protesters in Le Mans and La Paz call for elections as des Moines votes"));
{ const m = N.stories([...rooms6("There is a new four-legged member of Pope Leo XIV's household."), ...rooms6("Google says attacker stole code of two Gemini AI models in data breach"), post("Reuters", 30, "Finance, football, fires and floods kept our graphics desk busy this year.")], { now }); assert.deepEqual(m.map(s => /Google/.test(s.title)), [true], m.map(s => s.title).join(" / ")); }

/* A place many newsrooms cover at once becomes one rolling story, and one busy newsroom can't cause that */
const rooms = ["Reuters", "AP", "CNN", "NPR", "Politico", "NBC News", "Al Jazeera", "New York Times"], cuba = ["US launches strikes on Cuba", "Cuba cuts diplomatic ties with the US", "Airlines halt flights to Cuba after strikes", "World leaders condemn strikes on Cuba", "Protests in Havana after the attack"];
const storm = [...day, ...rooms.flatMap((o, i) => cuba.slice(0, 3 + i % 3).map((t, j) => post(o, 30 + i * 9 + j * 41, `${t}, ${["officials say", "witnesses say", "sources tell us"][j % 3]}`)))]; l = N.stories(storm, { now, shared: [{ title: "US strikes Cuba", url: "https://a.example", outlet: "A", accounts: 160 }] });
assert.equal(l[0].rolling, "CU"); assert.equal(l[0].outlets.length, 8); assert.equal(l[0].sharers, 160); assert.equal(l.filter(s => s.items.some(i => /Cuba/.test(i.text))).length, 1); assert.ok(find(l, /41 in Nigeria/), "other stories survive a huge one");
{ const busy = (cc, lines) => rooms.flatMap((o, i) => [0, 1, 2].map(j => post(o, 20 + i * 11 + j * 50, lines[(i + j) % lines.length])));
  const m = N.stories([...busy("CN", ["China reports record 99 space launches", "China's exports climb again", "China opens new rail line", "Chinese carmakers expand in Europe"]), ...busy("UA", ["Russia's manufacturing grows as Ukraine war drags on - PMI", "Russian drones kill four in Ukraine's Kharkiv", "Missile strike on Ukraine's Odesa port", "Ukraine says it shot down 90 drones"])], { now });
  assert.ok(!m.some(s => s.rolling === "CN"), "a busy country isn't breaking news by itself"); const ua = m.find(s => s.rolling); assert.equal(ua.rolling, "UA"); assert.doesNotMatch(ua.title, /manufacturing/); }
{ const m = N.stories([...storm, post("Washington Post", 60, "Officials say witnesses described strikes after the attack, and airlines halt flights")], { now }); assert.ok(m[0].items.some(i => /described strikes/.test(i.text)), "a post that doesn't name the place still joins"); }
assert.ok(!N.stories([...day, ...Array.from({ length: 40 }, (_, i) => post("Kyiv Independent", i * 9, `Ukraine update number ${i} about ${["energy", "politics", "sport", "culture"][i % 4]} in Ukraine`))], { now }).some(s => s.rolling === "UA"));
assert.equal(N.breaking([{ outlets: rooms, first: now - H, last: now }], now).length, 1); assert.equal(N.breaking([{ outlets: rooms, first: now - 5 * H, last: now }], now).length, 0); assert.equal(N.breaking([{ outlets: ["AP"], first: now, last: now }], now).length, 0);
assert.equal(N.tidy("China opposes US action reut.rs/4fV2Lj1"), "China opposes US action"); assert.equal(N.tidy("Cuba cuts ties – live"), "Cuba cuts ties");
assert.equal(N.standing({ outlets: ["A", "B"], items: [1, 2, 3], claims: 2 }).level, 1); assert.deepEqual(N.stories([], { now }), []);
{ const many = Array.from({ length: 1300 }, (_, i) => post(rooms[i % 8], i, `${["Fire", "Flood", "Crash", "Strike", "Vote"][i % 5]} ${["alpha", "bravo", "delta", "gamma", "sigma", "omega", "kappa"][i % 7]}${i % 90} hits ${["Peru", "Chad", "Laos", "Fiji", "Mali"][i % 5]} town ${i % 200}`)), t = performance.now(); N.stories(many, { now }); assert.ok(performance.now() - t < 2500, "grouping a full day stays quick"); }

/* What people are sharing */
assert.deepEqual(src.parseShared([{ title: "A", url: "https://a.example/x", history: [{ accounts: "2" }, { accounts: "3" }, { accounts: "90" }] }, { title: "B", url: "javascript:alert(1)" }, { title: "Vieux", url: "https://b.example", language: "fr" }, { title: "Old", url: "https://c.example", published_at: "2020-01-01" }]), [{ title: "A", url: "https://a.example/x", outlet: "a.example", accounts: 5 }]);
assert.deepEqual(src.parseTrends([{ displayName: "T", link: "/profile/did:plc:a/feed/b", category: "politics", startedAt: "2026-12-29T00:00:00Z" }, { displayName: "S", link: "/profile/did:plc:a/feed/b", category: "sports" }, { displayName: "X", link: "https://evil.example" }]).map(t => t.url), ["https://bsky.app/profile/did:plc:a/feed/b"]); assert.deepEqual(src.parseShared(null), []); assert.deepEqual(src.parseTrends({}), []);

/* What providers say about themselves */
const item = (title, tag, t) => `<item><title><![CDATA[${title}]]></title><guid isPermaLink="false">https://status.aws.amazon.com/#${tag}_${Math.floor(t / 1000)}</guid></item>`;
const aws = net.parseAws([item("Service is operating normally: [Resolved] Metrics", "connect-eu-central-1", now - H), item("Service impact: Metrics", "connect-eu-central-1", now - 3 * H), item("Service disruption: Increased Error Rates", "multipleservices-me-central-1", now - 9 * H), item("Service disruption: Increased Error Rates", "multipleservices-me-central-1", now - 99 * H), item("Service impact: Slow launches", "ec2-us-west-2", now - H)].join(""));
assert.deepEqual(Object.keys(aws).sort(), ["me-central-1", "us-west-2"], "resolved problems are dropped"); assert.equal(aws["me-central-1"].major, true); assert.ok(Math.abs(aws["me-central-1"].since - (now - 99 * H)) < 1000); assert.equal(aws["us-west-2"].text, "Slow launches"); assert.deepEqual(net.parseAws("<html>"), {});
assert.deepEqual(net.parseOracle({ regionHealthReports: [{ regionCanonicalName: "a", serviceHealthReports: [{ serviceStatus: "NormalPerformance" }] }, { regionCanonicalName: "b", serviceHealthReports: [{ serviceStatus: "ServiceDegradation", serviceName: "Compute" }] }] }).b.text, "1 service affected, including Compute");
const official = { aws: { readable: true, regions: aws }, azure: { readable: false, regions: {} } }, row = (code, state, o) => ({ id: "aws:" + code, provider: "aws", net: "AWS", name: code, code, state, ...o });
assert.equal(S.compare(row("me-central-1", "ok"), official).kind, "clash", "they say broken, it answers"); assert.equal(S.compare(row("eu-west-1", "down"), official).kind, "clash", "they say fine, it doesn't answer"); assert.equal(S.compare(row("me-central-1", "down"), official).kind, "agree"); assert.equal(S.compare(row("us-west-2", "ok"), official).kind, "note"); assert.equal(S.compare(row("eu-west-1", "ok"), official).kind, "agree"); assert.equal(S.compare({ provider: "azure", net: "Azure", code: "x", state: "down" }, official).kind, "unchecked"); assert.equal(S.compare(row("x", "unknown"), official), null, "a bad connection here proves nothing"); assert.equal(S.compare(row("x", "ok"), {}), null);
const drop = { whole: true, drop: .4, cc: "VE", says: "40% of its networks stopped answering pings", since: now - H }, c = S.clashes({ regions: [row("eu-west-1", "down"), row("me-central-1", "ok")], pops: [{ id: "cf:CCS", cc: "VE", state: "ok", name: "Caracas" }], drops: [drop], official }, geo.ctry.get.bind(geo.ctry) && (cc => geo.ctry.get(cc).name), now);
assert.deepEqual(c.map(x => x.id), ["node:aws:eu-west-1", "country:VE", "node:aws:me-central-1"]); assert.equal(S.clashes({ pops: [{ cc: "VE", state: "down", since: now, posted: {} }], drops: [drop] }).length, 0, "Cloudflare agrees something is wrong");

/* Project 2025 goals that fit the warning signs */
const goal = (k, status, date = "2025-03-01") => [k + "0000000000", "Agency", "Goal " + k, status, date, [], 0], bp = { goals: [goal("2d460b19", 2), goal("9e7cc183", 2), goal("c14c64d6", 1, ""), goal("3ee75d7d", 0, ""), goal("24fbafc4", 2)], subjects: [], updated: "2026-11-30" };
const last = plan.lasting(bp); assert.deepEqual(last.map(x => [x.k, x.weight]), [["silence", 1], ["grip", 1], ["grip", .5]], "goals not started and ordinary policy don't count");
assert.ok(Object.values(plan.MATCH).every(k => k in home.SIGNS)); assert.equal(rules.signPoints(0), 0); assert.equal(rules.signPoints(.5), 4); assert.equal(rules.signPoints(1), 4); assert.equal(rules.signPoints(20), 7);
const base = { events: [], quiet: [], wars: {}, markets: [], reports: { wiki: [], news: [] } }, us = an.rate({ ...base, blueprint: bp }, now).find(r => r.cc === "US"), part = us.parts.find(p => p.key === "home"); assert.equal(part.pts, 9); assert.deepEqual(part.why, ["Tightening grip on power, from 2 Project 2025 goals", "Silencing, from 1 Project 2025 goal"]); assert.equal(us.change, 0, "a lasting policy isn't a rise"); assert.equal(an.rate(base, now).length, 0);
const p = home.pressure([], [], now, 14, false, last)[0]; assert.equal(p.last, 0); assert.equal(p.n, 0); assert.equal(p.lasting, 3);

/* Warning signs in one state */
await A.loadAreas(); const rep = (text, name, cc, lon, lat, o) => ({ text, kind: "civic", time: now - H, place: { name, cc, lon, lat, ...o } });
const regional = R.rateRegions({ ...base, reports: { news: [], wiki: [rep("Federal agents shot at protesters in Portland", "Portland, United States", "US", -122.68, 45.52), rep("Police fire tear gas at protesters in Portland", "Portland, United States", "US", -122.68, 45.52), rep("The president purges the army", "Washington, United States", "US", -77, 38.9), rep("Journalists arrested across the country", "Iran", "IR", 53, 32, { rough: true })] } }, now);
assert.deepEqual(regional.map(r => r.name), ["Oregon"], "only signs tied to a place, and never national power moves"); assert.equal(regional[0].parts[0].key, "home"); assert.equal(regional[0].parts[0].pts, 5);
console.log("All news checks passed");
