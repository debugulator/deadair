// Which feeds run and how often. Each one puts what it reads into D, and a failed one keeps its last good copy.
import { S, D, HEALTH, feed, store, emit } from "../core/state.js";
import { EVENT_FEEDS, canadaWeather, bcEvacuations } from "./hazards.js";
import { EUROPE } from "./europe.js";
import { NATIONAL } from "./national.js";
import { redCross } from "./redcross.js";
import { wars, rising } from "./wikipedia.js";
import { headlines, shared, trends, pizza, chatter } from "./social.js";
import { papers } from "./papers.js";
import { relay } from "./relay.js";
import { RELAY } from "../config.js";
import { markets } from "./markets.js";
import { adviceIndex, adviceFor } from "./advice.js";
import { spaceWeather, radar } from "./context.js";
import { emergencies } from "./emergencies.js";
import { ioda, cloudflare, clouds, official, services, infocon } from "./network.js";
import { blueprint, travel } from "./local.js";

/** The relay's extra sources. When it stops answering, what it sent stays for up to two hours and then goes, because an old warning is worse than none. */
function viaRelay(arrived, changed) {
  let last = 0;
  D.feeds.relay = { events: {}, warned: [] };
  feed("relay", "Extra sources (relay)", 600, async () => {
    try {
      await relay({
        onNews: l => arrived(l, false),
        onEvents(part, events, countries) {
          D.feeds.relay.events[part] = events;
          if (countries) D.feeds.relay.warned = countries;
          last = Date.now();
          changed();
        },
      });
    } catch (e) {
      if (Date.now() - last > 2 * 36e5) D.feeds.relay = { events: {}, warned: [] };
      throw e;
    }
  });
}
/** Collects headlines from every source into D.reports.news, once each, and lets go of the oldest. */
export function gather(changed, most = 4000) {
  const seen = new Set();
  let floor = 0; // nothing older than this comes back once it has been let go
  return (items, fresh) => {
    const { news } = D.reports;
    for (const i of items)
      if (!seen.has(i.url) && i.time >= floor) {
        seen.add(i.url);
        i.isNew = fresh;
        news.push(i);
      }
    // A page left open for days would otherwise fill up with last week's news.
    const week = Date.now() - 7 * 864e5;
    const full = news.length > most;
    if (full || news[0]?.time < week) {
      D.reports.news = news
        .filter(n => n.time > week)
        .sort((a, b) => b.time - a.time)
        .slice(0, most * 0.85)
        .reverse();
      seen.clear();
      for (const n of D.reports.news) seen.add(n.url);
      floor = full ? D.reports.news[0].time : week;
    }
    changed();
  };
}
/** Start every feed. changed() is called when part of a slow one arrives early. */
export function startFeeds(changed) {
  for (const f of EVENT_FEEDS)
    feed(f.id, f.name, f.every, async () => {
      const r = await f.run(part => {
        D.reports.wiki = part;
        changed();
      });
      f.reports ? (D.reports.wiki = r) : (D.feeds[f.id] = r);
    });
  HEALTH.news = { name: "Live headlines (Bluesky)", state: "wait" };
  const arrived = gather(changed);
  const news = () =>
    headlines(arrived, up => {
      Object.assign(HEALTH.news, {
        state: up ? "good" : "bad",
        at: up ? Date.now() : HEALTH.news.at,
        why: up ? "" : "connection dropped, reconnecting",
      });
      emit("health");
    }).catch(e => {
      Object.assign(HEALTH.news, { state: "bad", why: e.message });
      emit("health");
      setTimeout(news, 60000);
    });
  news();
  feed("papers", "Local newsrooms", 1200, async () => {
    await new Promise(f => setTimeout(f, 3000)); // let the map and the official feeds go first
    await papers(l => arrived(l, false));
  });
  feed("wars", "Deadliest conflicts (Wikipedia)", 43200, async () => {
    await new Promise(f => setTimeout(f, 2500));
    D.wars = await wars();
  });
  feed("ioda", "Internet outage detection (IODA)", 600, async () => {
    D.drops = await ioda();
  });
  feed("cloudflare", "Cloudflare locations", 120, async () => {
    D.pops = await cloudflare();
  });
  feed(
    "clouds",
    "Cloud region checks",
    300,
    async () => {
      const first = !D.regions.length;
      const r = await clouds(x => {
        if (first && x.state !== "down") {
          D.regions = [...D.regions, x];
          changed();
        }
      });
      D.regions = r.rows;
      D.offline = r.offline;
      if (r.offline) throw new Error("your own connection looks unreliable");
    },
    false,
  );
  feed(
    "markets",
    "Betting odds (Polymarket)",
    600,
    async () => {
      D.markets = await markets();
    },
    false,
  );
  feed(
    "advice",
    "UK travel warnings",
    1800,
    async () => {
      const list = await adviceIndex();
      const cache = store.get("advice", {});
      for (const cc in list) {
        const c = cache[cc];
        if (!c || c.changed !== list[cc].changed || !Number.isInteger(c.level) || !Array.isArray(c.words)) continue;
        const partly = c.level > 0 && c.level < 4;
        if (partly && !(Array.isArray(c.parts) && c.parts.some(b => b?.tag !== "h2"))) continue; // kept before the wording was
        Object.assign(list[cc], {
          level: c.level,
          words: c.words.map(String).slice(0, 4),
          ...(partly && { parts: c.parts.map(b => ({ tag: String(b?.tag), text: String(b?.text) })) }),
        });
      }
      D.advice = list;
      changed();
      // The list says when a page changed, not the warning itself. Fetch those a few at a time, most relevant first, and only when they've changed.
      const hot = new Set([...S.watch, ...D.ratings.map(r => r.cc)]);
      const todo = Object.values(list)
        .filter(a => a.level === undefined)
        .sort((a, b) => hot.has(b.cc) - hot.has(a.cc) || b.changed - a.changed);
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let a; (a = todo.shift());) {
            try {
              Object.assign(a, await adviceFor(a.slug));
            } catch {
              continue;
            }
            if (todo.length % 12 === 0) changed();
          }
        }),
      );
      store.set(
        "advice",
        Object.fromEntries(
          Object.values(list)
            .filter(a => a.level !== undefined)
            .map(a => [a.cc, { changed: a.changed, level: a.level, words: a.words, parts: a.parts }]),
        ),
      );
    },
    false,
  );
  feed(
    "travel",
    "US and Canadian travel warnings",
    3600,
    async () => {
      D.travel = await travel();
    },
    false,
  );
  feed(
    "declared",
    "States of emergency (US and Canada)",
    1800,
    async () => {
      D.feeds.declared = await emergencies();
    },
    false,
  );
  if (RELAY) viaRelay(arrived, changed);
  feed("eccc", "Environment Canada warnings", 300, async () => {
    D.feeds.eccc = await canadaWeather();
  });
  feed(
    "ifrc",
    "Red Cross emergencies",
    10800,
    async () => {
      D.feeds.ifrc = await redCross();
    },
    false,
  );
  D.feeds.national = {};
  for (const f of [...EUROPE, ...NATIONAL])
    feed(
      "nat-" + f.id,
      f.name,
      f.every,
      async () => {
        D.feeds.national[f.id] = await f.run();
      },
      false,
    );
  feed(
    "bc",
    "BC evacuation orders",
    900,
    async () => {
      D.feeds.bc = await bcEvacuations();
    },
    false,
  );
  feed(
    "shared",
    "News shared on Mastodon",
    600,
    async () => {
      D.shared = await shared();
    },
    false,
  );
  feed(
    "trends",
    "Trending topics (Bluesky)",
    600,
    async () => {
      D.trends = await trends();
    },
    false,
  );
  feed(
    "official",
    "Cloud providers' own status pages",
    300,
    async () => {
      D.official = await official();
      if (Object.values(D.official).every(o => !o.readable)) throw new Error("no status page answered");
    },
    false,
  );
  feed(
    "rising",
    "Wikipedia reading spikes",
    21600,
    async () => {
      D.rising = await rising();
    },
    false,
  );
  feed(
    "pizza",
    "Pentagon pizza chatter (Bluesky)",
    1800,
    async () => {
      D.pizza = await pizza();
    },
    false,
  );
  feed(
    "chatter",
    "Posting rates (Bluesky)",
    300,
    async () => {
      const rates = await chatter();
      const hist = store.get("chatter", {});
      for (const [t, rate] of Object.entries(rates)) {
        const h = Array.isArray(hist[t]) ? hist[t].filter(Number.isFinite) : [];
        const s = [...h].sort((a, b) => a - b);
        const mid = s[s.length >> 1];
        D.chat[t] = { rate, ratio: h.length >= 6 && mid ? rate / mid : 0 };
        h.push(+rate.toFixed(3));
        hist[t] = h.slice(-288);
      }
      store.set("chatter", hist);
    },
    false,
  );
  feed("services", "Service status pages", 300, async () => {
    D.services = await services();
    D.infocon = await infocon().catch(() => null);
  });
  feed("space", "Space weather (NOAA)", 900, async () => {
    D.space = await spaceWeather();
  });
  feed("radar", "Rain radar (RainViewer)", 600, async () => {
    D.radar = await radar();
    emit("radar");
  });
  feed(
    "blueprint",
    "Project 2025 trackers",
    21600,
    async () => {
      D.blueprint = await blueprint();
    },
    false,
  );
}
