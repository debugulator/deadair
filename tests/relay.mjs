// The relay itself, and the site's side of it. Neither may trust what it's given, and the site has to manage without.
import assert from "node:assert";
import fs from "node:fs";
import { headlines, warnings, tsunamis } from "../relay/src/read.js";
import { GROUPS, METEOALARM } from "../relay/src/sources.js";
import { Desk } from "../relay/src/desk.js";
import { route, SITE } from "../relay/src/route.js";
import { rss, alarm, atom } from "./samples.mjs";

const now = Date.UTC(2026, 11, 30, 4);
const HOUR = 36e5;
console.warn = console.error = () => {};

/* Reading what sources send */
{
  const got = headlines(rss(), "www.radiotamazuj.org");
  assert.deepEqual(
    got.map(x => x.t),
    ["Opinion| Kiir’s fee & a test", "MSF suspends activities in Boma", "Only a date"],
    "entities and CDATA are undone, and links to other sites or odd addresses are dropped",
  );
  assert.equal(got[1].d, Date.UTC(2026, 11, 29, 10, 20, 6));
  assert.deepEqual([got[1].day, got[2].day], [undefined, 1], "a date without a time says so");
  assert.deepEqual(headlines("<html>Down for repairs</html>", "x.org"), []);

  const w = warnings(alarm(now), now);
  assert.deepEqual(
    w.map(x => [x.k, x.sev, x.areas]),
    [
      ["wind", 3, ["Gironde", "Landes"]],
      ["flood", 2, ["Vendée"]],
    ],
    "yellow, expired, cancelled, all-clear and test warnings are left out, and areas under one warning join up",
  );
  assert.throws(() => warnings("<html>", now));

  assert.deepEqual(
    tsunamis(atom("Warning", now), now).map(t => [t.level, t.place, t.lat, t.lon]),
    [["Warning", "95 miles S of Sand Point, Alaska", 54.2, -160.1]],
  );
  assert.deepEqual(tsunamis(atom("Information", now), now), [], "an information notice means no danger");
  assert.deepEqual(tsunamis(atom("Warning", now - 48 * HOUR), now), [], "old ones are over");
}

/* One copy for everybody, and the last good one when a source is down */
{
  let t = now;
  let asked = 0;
  let up = true;
  const saved = new Map();
  const store = { get: async k => saved.get(k), put: async (k, v) => void saved.set(k, structuredClone(v)) };
  const get = async url => {
    asked++;
    if (!up || url.includes("broken")) return new Response("no", { status: 500 });
    return new Response("a,b");
  };
  const read = x => x.split(",");
  const groups = {
    g: {
      every: 10,
      keep: 100,
      sources: [
        { id: "one", url: "https://a.test/", read },
        { id: "bad", url: "https://broken.test/", read },
      ],
    },
  };
  const desk = new Desk(groups, store, get, () => t);
  const [a, b] = await Promise.all([desk.read("g"), desk.read("g")]);
  assert.equal(asked, 2, "two visitors at once cost one round");
  assert.deepEqual(
    [a.sources, a.of],
    [{ one: { at: now, items: ["a", "b"] } }, 2],
    "one bad source doesn't spoil the rest",
  );
  assert.deepEqual(b.sources, a.sources);
  t += 5;
  await desk.read("g");
  assert.equal(asked, 2, "a fresh copy is reused");

  up = false;
  t += 20;
  let job;
  const c = await desk.read("g", j => (job = j));
  assert.deepEqual(c.sources.one.items, ["a", "b"], "the old copy is served at once while a new one is fetched");
  await job;
  assert.equal((await desk.read("g")).sources.one.at, now, "and it stays when the source has gone down");
  assert.equal(asked, 4, "a source that's down isn't asked again until it's due");

  assert.match((await desk.status()).g.bad, /^no answer yet \(answered 500\)$/, "the status page says why");
  const again = new Desk(groups, store, get, () => t);
  assert.deepEqual((await again.read("g", () => {})).sources.one.items, ["a", "b"], "copies survive a restart");
  t += 200;
  assert.deepEqual((await desk.read("g", () => {})).sources, {}, "a copy that's too old is dropped");

  const flood = new Desk(
    { g: { ...groups.g, sources: [groups.g.sources[0]] } },
    store,
    async () => new Response("x".repeat(13e6)),
    () => t + 1e4,
  );
  saved.clear();
  assert.deepEqual((await flood.read("g")).sources, {}, "a reply that's far too large is refused");

  // Redirects: followed within a source's own site, never away from it, and not for ever
  const go = async (...stops) => {
    const seen = [];
    const d = new Desk(
      { g: { ...groups.g, sources: [groups.g.sources[0]] } },
      { get: async () => {}, put: async () => {} },
      async (url, o) => {
        assert.equal(o.redirect, "manual");
        seen.push(url);
        const to = stops[seen.length - 1];
        return to ? new Response(null, { status: 302, headers: { location: to } }) : new Response("a,b");
      },
      () => t,
    );
    const got = (await d.read("g")).sources.one?.items;
    return [got, seen.length];
  };
  assert.deepEqual(await go("https://www.a.test/feed", "/feed/"), [["a", "b"], 3], "moves within the site are fine");
  assert.deepEqual(await go("https://evil.test/"), [undefined, 1], "never to another site");
  assert.deepEqual(await go("https://nota.test/"), [undefined, 1], "or one that only looks the same");
  assert.deepEqual(await go("http://a.test/"), [undefined, 1], "or an unencrypted address");
  assert.deepEqual(await go(...Array(9).fill("/again")), [undefined, 6], "or round and round");
}

/* Who gets an answer */
{
  const ask = (path, { origin = SITE, method = "GET", fail } = {}) =>
    route(new Request("https://relay.test" + path, { method, headers: origin ? { origin } : {} }), GROUPS, () => ({
      read: async n => {
        if (fail) throw new Error("inner detail");
        return { group: n };
      },
      status: async () => ({ fine: 1 }),
    }));
  const good = await ask("/v1/news");
  assert.equal(good.status, 200);
  assert.equal(good.headers.get("access-control-allow-origin"), SITE);
  assert.deepEqual(await good.json(), { group: "news" });
  assert.equal((await ask("/v1/news?url=https://evil.test/")).status, 200, "an address in the request changes nothing");
  assert.equal((await ask("/v1/https://evil.test/")).status, 404);
  assert.equal((await ask("/v1/constructor")).status, 404);
  assert.equal((await ask("/v1/news", { method: "POST" })).status, 405);
  const other = await ask("/v1/news", { origin: "https://evil.test" });
  assert.deepEqual([other.status, other.headers.get("access-control-allow-origin")], [403, null]);
  assert.equal((await ask("/", { origin: "" })).status, 200, "the status page opens in a browser");
  const bad = await ask("/v1/news", { fail: true });
  assert.equal(bad.status, 503);
  assert.doesNotMatch(await bad.text(), /inner detail/, "faults aren't described to strangers");
}
for (const [name, g] of Object.entries(GROUPS)) {
  assert.ok(g.sources.length <= 50, name + " fits Cloudflare's limit");
  for (const s of g.sources) assert.match(s.url, /^https:\/\//, s.id);
}

/* The site's side */
const site = new URL("../site/", import.meta.url);
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
await (await import("../site/core/geo.js")).loadGeo();
const { relayNews, relayWarnings, relayTsunamis } = await import("../site/feeds/relay.js");
const { WIRES, RELAY } = await import("../site/config.js");
const { ctry } = await import("../site/core/geo.js");
{
  assert.deepEqual(
    Object.keys(WIRES).sort(),
    GROUPS.news.sources.map(s => s.id).sort(),
    "both sides know the same newsrooms",
  );
  for (const s of GROUPS.news.sources) assert.equal(WIRES[s.id][2], new URL(s.url).hostname, s.id);
  for (const cc of Object.values(METEOALARM)) assert.ok(ctry.has(cc), cc);
  const page = fs.readFileSync(new URL("index.html", site), "utf8");
  if (RELAY)
    assert.ok(page.includes(` ${RELAY} `) || page.includes(` ${RELAY}/`), "the relay's address is in connect-src");

  const wrap = (id, ...items) => ({ sources: { [id]: { at: now, items } } });
  const u = "https://www.radiotamazuj.org/en/x";
  const news = relayNews(
    wrap(
      "tamazuj",
      { t: "At least 40 killed in clashes in Pibor", u, d: now - HOUR },
      { t: "Bad link in this headline", u: "javascript:alert(1)", d: now },
      { t: "Another site's page, not theirs", u: "https://evil.test/", d: now },
      null,
      7,
    ),
    now,
  );
  assert.deepEqual(
    news.map(r => [r.outlet, r.kind, r.deaths, r.place.name]),
    [["Radio Tamazuj", "conflict", 40, "South Sudan"]],
  );
  assert.deepEqual(relayNews(wrap("stranger", { t: "A newsroom nobody has heard of", u, d: now }), now), []);

  const [w] = relayWarnings(
    wrap(
      "FR",
      { k: "wind", sev: 3, areas: ["Gironde", "Landes"], from: now, until: now + HOUR },
      { k: "wind", sev: 9, until: now + HOUR },
      { k: "rain", sev: 2, areas: [], until: now - 1 },
    ),
    now,
  );
  assert.deepEqual([w.title, w.place, w.sev, w.cc], ["Red wind warning", "Gironde, Landes, France", 3, "FR"]);
  assert.ok(Math.abs(w.lat - 44.4) < 1 && !w.rough, "placed at the regions it names");
  const wave = { k: "coastal", sev: 2, areas: ["Costa - Gipuzkoa litoral"], from: now, until: now + HOUR };
  const [coast] = relayWarnings(wrap("ES", wave), now);
  assert.ok(coast.lat > 42.5 && !coast.rough, "a coastal warning isn't placed in the middle of the country");
  assert.deepEqual(
    relayWarnings(wrap("GB", { ...wave, k: "flood" }), now),
    [],
    "English floods are already read directly",
  );
  assert.equal(
    relayTsunamis(wrap("PAAQ", { level: "Warning", place: "Off Alaska", lat: 54, lon: -160, d: now }), now)[0].sev,
    3,
  );
  for (const junk of [
    null,
    5,
    "x",
    [],
    {},
    { sources: null },
    { sources: { FR: 1, tamazuj: { items: "x" }, PAAQ: { items: [null, 1] } } },
  ])
    assert.deepEqual(
      [relayNews(junk, now), relayWarnings(junk, now), relayTsunamis(junk, now)],
      [[], [], []],
      "junk: " + JSON.stringify(junk),
    );
}
console.log("All relay checks passed");
