// Is the internet still up, and where isn't it?
import { CLOUDS, KNOWN_DOWN, SERVICES, CHECK_FROM } from "../config.js";
import { getJSON, getText } from "./sources.js";
import { airports, findPlace, ctry, regionPoint, regionCountry, km, ccAt } from "../core/geo.js";

import { store } from "../core/state.js";

/* ---------- Cloudflare's own status for each of its locations ---------- */
const CF = {
  operational: ["ok", "Working normally"],
  degraded_performance: ["slow", "Running slowly"],
  partial_outage: ["down", "Offline, traffic sent elsewhere"],
  major_outage: ["down", "Offline"],
  under_maintenance: ["work", "Planned maintenance"],
};
export async function cloudflare() {
  const d = await getJSON("https://www.cloudflarestatus.com/api/v2/summary.json");
  const notes = new Map();
  // Notices name a site by its airport code, as in "YYZ (Toronto) on 2026-12-29".
  for (const n of [
    ...(d.incidents || []),
    ...(d.scheduled_maintenances || []).filter(m => m.status === "in_progress" || m.status === "verifying"),
  ])
    for (const [, code] of n.name.matchAll(/\b([A-Z]{3})\b(?= \()/g))
      notes.set(code, {
        text: n.name,
        planned: n.impact === "maintenance",
        until: Date.parse(n.scheduled_until) || null,
        url: n.shortlink,
      });
  return d.components.flatMap(c => {
    const m = c.name.match(/^(.*?)\s*-?\s*\(([A-Z]{3})\)\s*$/);
    if (!m) return [];
    let at = airports[m[2]] && { lon: airports[m[2]][0], lat: airports[m[2]][1] };
    const p = findPlace(m[1]);
    if (p && !p.rough && (!at || km(at, p) > 400)) at = p;
    at ||= p;
    if (!at) return [];
    let [state, words] = CF[c.status] || CF.operational;
    const posted = notes.get(m[2]);
    if (posted?.planned) {
      state = "work";
      words = "Planned maintenance";
    }
    return [
      {
        cc: ccAt(at.lon, at.lat) || p?.cc,
        posted,
        id: "cf:" + m[2],
        net: "Cloudflare",
        name: m[1].replace(/, Macedonia$/, ", North Macedonia"),
        code: m[2],
        lon: at.lon,
        lat: at.lat,
        state,
        words,
        since: Date.parse(c.updated_at),
      },
    ];
  });
}

/* ---------- Cloud regions, contacted from this browser ---------- */
async function knock(url, opaque) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 9000);
  const s = performance.now();
  try {
    const r = await fetch(url, {
      signal: c.signal,
      cache: "no-store",
      mode: opaque ? "no-cors" : "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return opaque || r.ok ? performance.now() - s : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
const memory = Object.assign(Object.create(null), store.get("regions", {})); // region -> {ms: usual delay, down: when it stopped answering}
export async function clouds(onEach) {
  const jobs = CLOUDS.flatMap(c => c.regions.map(r => ({ c, r }))).sort((a, b) => (a.r.lon % 7) - (b.r.lon % 7));
  const out = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let j; (j = jobs.shift());) {
        const { c, r } = j;
        const id = c.id + ":" + r.id;
        let ms = await knock(c.url(r.id), c.opaque);
        if (ms === null) ms = await knock(c.url(r.id), c.opaque);
        const m = (memory[id] ??= {});
        let state = "ok";
        if (ms === null) {
          state = "down";
          m.down ??= Date.now();
        } else {
          delete m.down;
          if (m.ms && ms > 1000 && ms > m.ms * 4) state = "slow";
          m.ms = m.ms ? m.ms * 0.8 + ms * 0.2 : ms;
        }
        const row = {
          id,
          net: c.name,
          provider: c.id,
          name: r.label,
          code: r.id,
          lon: r.lon,
          lat: r.lat,
          state,
          ms,
          since: m.down,
          known: KNOWN_DOWN[id],
          words: state === "down" ? "Not answering" : state === "slow" ? "Much slower than usual" : "Answering",
        };
        out.push(row);
        onEach?.(row);
      }
    }),
  );
  // If nearly everything failed, the problem is this connection, not the world.
  const failed = out.filter(r => r.state === "down").length;
  const offline = !navigator.onLine || failed > out.length * 0.5;
  if (offline)
    out.forEach(r => {
      if (r.state === "down") {
        r.state = "unknown";
        r.words = "Couldn't check";
        delete memory[r.id].down;
      }
    });
  store.set("regions", memory);
  return { rows: out, offline };
}

/* ---------- What the providers say about themselves ---------- */
/** Open problems on AWS's status feed, by region. Each notice is tagged with its service and region, newest first. */
export function parseAws(xml) {
  const threads = new Map();
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const get = t =>
      (item.match(new RegExp(`<${t}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) || [])[1]?.trim() || "";
    const tag = /#(.+)_(\d{9,11})$/.exec(get("guid"));
    if (!tag) continue;
    (threads.get(tag[1]) || threads.set(tag[1], []).get(tag[1])).push({ title: get("title"), t: +tag[2] * 1000 });
  }
  const out = {};
  for (const [tag, l] of threads) {
    l.sort((a, b) => b.t - a.t);
    if (/operating normally|\[resolved\]/i.test(l[0].title)) continue;
    const code = /(?:^|-)((?:us|eu|ap|sa|ca|me|af|il|mx|cn)-(?:gov-)?[a-z]+-\d)$/.exec(tag)?.[1] || "global";
    const fixed = l.findIndex(x => /operating normally/i.test(x.title));
    const open = fixed < 0 ? l : l.slice(0, fixed);
    const major = /^service disruption/i.test(l[0].title);
    if (out[code]?.major && !major) continue;
    out[code] = {
      text: l[0].title.replace(/^[^:]{5,40}:\s*/, "").slice(0, 200),
      major,
      since: open.at(-1).t,
      last: l[0].t,
      url: "https://health.aws.amazon.com/health/status",
    };
  }
  return out;
}
export function parseOracle(d) {
  const out = {};
  for (const r of d.regionHealthReports || []) {
    const bad = r.serviceHealthReports.filter(s => s.serviceStatus !== "NormalPerformance");
    if (bad.length)
      out[r.regionCanonicalName] = {
        text: `${bad.length} service${bad.length === 1 ? "" : "s"} affected, including ${bad[0].serviceName}`.slice(
          0,
          200,
        ),
        major: bad.length > 4 || bad.some(s => /outage|unavailable/i.test(s.serviceStatus)),
        since: null,
        url: "https://ocistatus.oraclecloud.com",
      };
  }
  return out;
}
/** Each provider's own account of its regions. Azure and Alibaba don't let web pages read theirs. */
export async function official() {
  const say = async (url, run) => {
    try {
      return { readable: true, url, regions: await run() };
    } catch {
      return { readable: false, failed: true, url, regions: {} };
    }
  };
  const shut = url => ({ readable: false, url, regions: {} });
  const [aws, oracle] = await Promise.all([
    say("https://health.aws.amazon.com/health/status", async () => {
      const x = await getText("https://status.aws.amazon.com/rss/all.rss");
      if (!x.includes("<channel>")) throw new Error("page layout changed");
      return parseAws(x);
    }),
    say("https://ocistatus.oraclecloud.com", async () =>
      (await getJSON("https://ocistatus.oraclecloud.com/api/v2/status.json")).status.indicator === "none"
        ? {}
        : parseOracle(await getJSON("https://ocistatus.oraclecloud.com/api/v2/components.json")),
    ),
  ]);
  return {
    aws,
    oracle,
    azure: shut("https://azure.status.microsoft"),
    alibaba: shut("https://status.alibabacloud.com"),
  };
}

/* ---------- Internet outage detection by Georgia Tech (IODA) ---------- */
const IODA = "https://api.ioda.inetintel.cc.gatech.edu/v2/";
const SAYS = {
  bgp: "of its internet routes disappeared",
  "ping-slash24": "of its networks stopped answering pings",
  "merit-nt": "less background traffic than usual",
};
const entity = Object.assign(Object.create(null), store.get("ioda-places", {}));
// This server drops the odd request, so ask up to three times.
async function askIoda(path) {
  for (let i = 1; ; i++)
    try {
      return (await getJSON(IODA + path)).data || [];
    } catch (e) {
      if (i === 3) throw e;
      await new Promise(f => setTimeout(f, 700 * i));
    }
}
export async function ioda() {
  const now = Math.floor(Date.now() / 1000);
  const out = [];
  const sets = await Promise.all(
    ["country", "region"].map(t =>
      askIoda(`outages/alerts?from=${now - 86400}&until=${now}&entityType=${t}&limit=5000`),
    ),
  );
  const last = new Map();
  for (const a of sets.flat()) {
    const k = [a.entity.type, a.entity.code, a.datasource].join();
    const o = last.get(k);
    if (!o || a.time >= o.a.time)
      last.set(k, { a, since: o && o.a.level !== "normal" && a.level !== "normal" ? o.since : a.time });
  }
  for (const { a, since } of last.values()) {
    if (a.level === "normal" || !a.historyValue || a.entity.code === "0") continue;
    const drop = 1 - a.value / a.historyValue;
    const weak = a.datasource === "merit-nt";
    const country = a.entity.type === "country";
    if (drop < (weak ? 0.6 : country ? 0.08 : 0.2) || (!country && (weak || a.historyValue < 40))) continue;
    let cc = a.entity.code;
    let at;
    let ne;
    let name = a.entity.name;
    if (country) at = ctry.get(cc);
    else {
      let e = entity[a.entity.code];
      if (!e || !("ne" in e)) {
        const x = (
          await askIoda(`entities/query?entityType=region&entityCode=${encodeURIComponent(a.entity.code)}`).catch(
            () => [],
          )
        )[0]?.attrs;
        if (x) {
          e = entity[a.entity.code] = { cc: x.country_code, country: x.country_name, ne: x.ne_region_id || null };
          store.set("ioda-places", entity);
        } else if (!e) {
          const c = regionCountry(a.entity.name);
          if (!c) continue;
          e = { cc: c, country: ctry.get(c)?.name || c };
        } // one bad lookup mustn't lose the rest
      }
      cc = e.cc;
      ne = e.ne;
      name = `${a.entity.name}, ${e.country}`;
      const r = regionPoint(cc, a.entity.name);
      const c = ctry.get(cc);
      at = r || (c && { lon: c.lon, lat: c.lat });
    }
    if (at)
      out.push({
        id: `ioda:${a.entity.code}:${a.datasource}`,
        name,
        cc,
        ne,
        lon: at.lon,
        lat: at.lat,
        drop,
        weak,
        whole: country,
        since: since * 1000,
        says: weak
          ? `${Math.round(drop * 100)}% ${SAYS[a.datasource]}`
          : `${Math.round(drop * 100)}% ${SAYS[a.datasource] || "drop in internet activity"}`,
        url: `https://ioda.inetintel.cc.gatech.edu/${a.entity.type}/${a.entity.code}`,
      });
  }
  return out;
}

/** Every region of a country that the outage service follows: its border file number -> its code there. */
export async function regionCodes(cc) {
  return Object.fromEntries(
    (await askIoda(`entities/query?entityType=region&relatedTo=country/${encodeURIComponent(cc)}&limit=500`))
      .filter(x => x.attrs?.ne_region_id)
      .map(x => [x.attrs.ne_region_id, String(x.code)]),
  );
}
/** How much of a region's internet was reachable over the past two days, as [{t, n}] for networks answering pings and for routes. */
export async function regionSignal(code) {
  const now = Math.floor(Date.now() / 1000);
  const rows = (
    await askIoda(`signals/raw/region/${encodeURIComponent(code)}?from=${now - 172800}&until=${now}&maxPoints=200`)
  ).flat();
  const line = id => {
    const s = rows.find(r => r?.datasource === id);
    return (s?.values || []).map((n, i) => ({ t: (s.from + i * s.step) * 1000, n })).filter(p => Number.isFinite(p.n));
  };
  return { pings: line("ping-slash24"), routes: line("bgp") };
}

export async function gcp() {
  const d = await getJSON("https://status.cloud.google.com/incidents.json");
  return d
    .filter(i => !i.end)
    .map(i => ({
      text: i.external_desc,
      url: "https://status.cloud.google.com/" + i.uri,
      where: (i.currently_affected_locations || []).map(l => l.title),
      since: Date.parse(i.begin),
    }));
}
/** Overall internet threat level from the SANS Internet Storm Center: green, yellow, orange or red. */
export const infocon = async () => {
  const s = (await getJSON("https://isc.sans.edu/api/infocon?json")).status;
  return ["green", "yellow", "orange", "red"].includes(s) ? s : null;
};
export async function services() {
  const rows = await Promise.all(
    Object.entries(SERVICES).map(async ([name, u]) => {
      try {
        const d = await getJSON(u + "/api/v2/summary.json", 12000);
        return {
          name,
          url: u,
          level: d.status.indicator,
          words: d.status.description,
          open: (d.incidents || [])
            .filter(i => i.impact !== "none")
            .map(i => ({
              text: String(i.name).slice(0, 160),
              url: i.shortlink || u,
              since: Date.parse(i.started_at || i.created_at),
            }))
            .slice(0, 3),
          planned: (d.scheduled_maintenances || []).filter(m => m.status === "in_progress").length,
        };
      } catch {
        return { name, url: u, level: "unknown", words: "Status page not answering" };
      }
    }),
  );
  try {
    const g = await gcp();
    rows.push({
      name: "Google Cloud",
      url: "https://status.cloud.google.com/",
      level: g.length ? "major" : "none",
      words: g.length ? `${g.length} open incident${g.length > 1 ? "s" : ""}` : "No open incidents",
    });
  } catch {
    rows.push({
      name: "Google Cloud",
      url: "https://status.cloud.google.com/",
      level: "unknown",
      words: "Status page not answering",
    });
  }
  if (rows.every(r => r.level === "unknown")) throw new Error("no status page answered");
  return rows;
}

// Too big for "somewhere in the country" to explain one city.
const WIDE = new Set(["US", "RU", "CA", "CN", "BR", "AU", "IN"]);

/* ---------- Quiet spots: places going silent, and what might explain it ---------- */
export function quietSpots({ drops = [], pops = [], regions = [] }, events, outages = [], now = Date.now()) {
  const sig = [
    ...drops.map(d => ({ ...d, kind: "internet", weight: d.weak ? 0.5 : d.drop > 0.5 ? 2 : 1 })),
    ...pops
      .filter(p => p.state === "down" && now - p.since < 432e5)
      .map(p => ({
        id: p.id,
        cc: p.cc,
        name: p.name,
        lon: p.lon,
        lat: p.lat,
        since: p.since,
        says: `Cloudflare's ${p.code} location went offline`,
        kind: "cdn",
        weight: 0.6,
        url: "https://www.cloudflarestatus.com",
      })),
    ...regions
      .filter(r => r.state === "down")
      .map(r => ({
        id: r.id,
        name: r.name,
        lon: r.lon,
        lat: r.lat,
        since: r.since,
        known: r.known,
        says: `${r.net}'s ${r.name} region isn't answering you`,
        kind: "cloud",
        weight: 1,
      })),
  ];
  const spots = [];
  for (const s of sig.sort((a, b) => b.weight - a.weight)) {
    s.cc ??= ccAt(s.lon, s.lat);
    // One place, one spot: join signals that are close together, or that a country-wide drop already covers.
    const near = spots.find(
      q =>
        !!q.known === !!s.known &&
        (km(q, s) < 250 || (q.cc && q.cc === s.cc && (s.whole || q.signals.some(x => x.whole)))),
    );
    if (near) {
      near.signals.push(s);
      near.since = Math.min(near.since, s.since);
      if (s.whole) Object.assign(near, { name: s.name, lon: s.lon, lat: s.lat });
    } else
      spots.push({
        id: "quiet:" + s.id,
        name: s.name,
        cc: s.cc,
        lon: s.lon,
        lat: s.lat,
        since: s.since,
        known: s.known,
        signals: [s],
      });
  }
  for (const q of spots) {
    q.score = q.signals.reduce((n, s) => n + s.weight, 0);
    q.kinds = new Set(q.signals.map(s => s.kind)).size;
    // Something nearby that happened up to two days before the drop, or since.
    q.causes = q.known
      ? []
      : [...outages, ...events]
          .filter(
            e =>
              (e.ongoing || e.time > q.since - 1728e5) &&
              e.cat !== "health" &&
              e.cat !== "drought" &&
              (e.cat !== "incident" ||
                /explo|blast|collaps|fire|sabotage|state of emergency|substation|power/i.test(e.title)),
          ) // a bus crash doesn't take a city offline
          .map(e => ({ e, d: km(q, e) }))
          .filter(({ e, d }) =>
            e.cat === "quake"
              ? d < (e.mag >= 7 ? 600 : e.mag >= 6 ? 300 : e.mag >= 5 ? 120 : 0)
              : e.cat === "fire"
                ? d < 60
                : q.signals.some(s => s.whole) || (e.rough && e.cat === "outage" && !WIDE.has(e.cc))
                  ? e.cc === q.cc
                  : !e.rough && d < 250,
          )
          .sort((a, b) => (b.e.cat === "outage") - (a.e.cat === "outage") || b.e.sev - a.e.sev || a.d - b.d)
          .slice(0, 4);
  }
  return spots.sort((a, b) => !!a.known - !!b.known || b.kinds - a.kinds || b.score - a.score || b.since - a.since);
}

/* ---------- Check any site from around the world (Globalping) ---------- */
export async function checkSite(host, onUpdate) {
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(host))
    throw new Error("That doesn't look like a public web address. Try something like example.com.");
  const r = await fetch("https://api.globalping.io/v1/measurements", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "http",
      target: host,
      locations: CHECK_FROM.map(country => ({ country, limit: 1 })),
      measurementOptions: { protocol: "HTTPS", request: { method: "HEAD" } },
    }),
  });
  if (r.status === 429) throw new Error("You've used up this hour's free checks. Try again later.");
  const j = await r.json();
  if (!r.ok)
    throw new Error(
      j.error?.type === "validation_error"
        ? "That doesn't look like a public web address. Try something like example.com."
        : j.error?.message || "The check couldn't start. Try again.",
    );
  for (let i = 0; i < 40; i++) {
    await new Promise(f => setTimeout(f, i ? 900 : 600));
    const d = await getJSON("https://api.globalping.io/v1/measurements/" + j.id);
    const rows = d.results.map(({ probe: p, result: x }) => ({
      lon: p.longitude,
      lat: p.latitude,
      name: `${p.city}, ${ctry.get(p.country)?.name || p.country}`,
      state:
        x.status === "in-progress"
          ? "wait"
          : x.status === "finished" && x.statusCode && x.statusCode < 500
            ? "ok"
            : "down",
      words: x.statusCode
        ? `${x.statusCode < 500 ? "Answered" : "Server error " + x.statusCode} in ${Math.round(x.timings?.total ?? 0)} ms`
        : x.status === "in-progress"
          ? "Checking"
          : "No answer",
    }));
    onUpdate(rows, d.status !== "in-progress");
    if (d.status !== "in-progress") return rows;
  }
}
