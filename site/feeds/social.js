// Bluesky and Mastodon: headlines from newsrooms, what people are sharing, and how fast they are posting.
import { OUTLETS, CHATTER } from "../config.js";
import { getJSON, utc } from "./http.js";
import { cut, report, foreign } from "../core/text.js";

const BSKY = "https://public.api.bsky.app/xrpc/";
const link = (did, rkey) => `https://bsky.app/profile/${did}/post/${rkey}`;
function headline(rec, outlet, url, time) {
  if (rec.langs?.length && !rec.langs.some(l => l.startsWith("en"))) return null;
  const ext = rec.embed?.external;
  let text = (rec.text || "")
    .replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "")
    .replace(/https?:\/\/\S+|\b[\w-]+(\.[\w-]+)+\/\S*/g, "")
    .replace(/\s*(Follow live updates|Read more( updates)?|Read more here|More here|Watch|Details):?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (ext?.title && (text.length < 25 || !text)) text = ext.title;
  return text && !foreign(text)
    ? report({ text: cut(text, 280), url: /^https?:/.test(ext?.uri || "") ? ext.uri : url, outlet, time, live: true })
    : null;
}
const QUIET = 15 * 6e4;
/** Loads recent headlines, then keeps a live connection open. */
export async function headlines(onItems, onState) {
  const handles = Object.keys(OUTLETS);
  const names = {};
  const lots = [];
  for (let i = 0; i < handles.length; i += 25) lots.push(handles.slice(i, i + 25)); // the most it allows at once
  const prof = {
    profiles: (
      await Promise.all(
        lots.map(l => getJSON(BSKY + "app.bsky.actor.getProfiles?" + l.map(h => "actors=" + h).join("&"))),
      )
    ).flatMap(p => p.profiles),
  };
  prof.profiles.forEach(p => (names[p.did] = OUTLETS[p.handle] || p.displayName));
  const past = await Promise.allSettled(
    prof.profiles.map(async p =>
      (await getJSON(`${BSKY}app.bsky.feed.getAuthorFeed?actor=${p.did}&limit=40&filter=posts_no_replies`)).feed
        .filter(f => !f.reason)
        .map(f =>
          headline(
            f.post.record,
            names[p.did],
            link(p.did, f.post.uri.split("/").pop()),
            Math.min(Date.now(), utc(f.post.indexedAt)),
          ),
        ),
    ),
  );
  onItems(
    past
      .flatMap(x => x.value || [])
      .filter(Boolean)
      .filter(x => x.time > Date.now() - 7 * 864e5),
    false,
  );
  let wait = 1000;
  let cursor = 0;
  let host = 0;
  let ws;
  let heard = 0;
  // A connection can die without saying so, for example after a laptop wakes up. Fifty newsrooms are never quiet for this long, so start a new one.
  setInterval(() => {
    if (ws?.readyState === 1 && Date.now() - heard > QUIET) ws.close();
  }, 60000);
  const open = () => {
    ws = new WebSocket(
      `wss://jetstream${1 + (host % 2)}.us-west.bsky.network/subscribe?wantedCollections=app.bsky.feed.post&${Object.keys(
        names,
      )
        .map(d => "wantedDids=" + d)
        .join("&")}${cursor ? "&cursor=" + cursor : ""}`,
    );
    ws.onopen = () => {
      wait = 1000;
      heard = Date.now();
      onState(true);
    };
    ws.onmessage = m => {
      heard = Date.now();
      let d;
      try {
        d = JSON.parse(m.data);
      } catch {
        return; // one garbled message isn't worth losing the connection over
      }
      cursor = d.time_us || cursor;
      const c = d.commit;
      if (d.kind !== "commit" || !c || !Object.hasOwn(names, d.did) || c.operation !== "create" || c.record?.reply)
        return;
      const h = headline(c.record, names[d.did], link(d.did, c.rkey), Math.floor(d.time_us / 1000));
      if (h) onItems([h], true);
    };
    ws.onclose = () => {
      onState(false);
      host++;
      setTimeout(open, wait);
      wait = Math.min(wait * 2, 60000);
    };
  };
  open();
}
/* ---------- What people are passing around ---------- */
/** News links shared most on Mastodon, with how many accounts shared each since yesterday. */
export function parseShared(list, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .filter(
      x =>
        typeof x?.title === "string" &&
        /^https:\/\//.test(x.url) &&
        (!x.language || x.language.startsWith("en")) &&
        !(now - Date.parse(x.published_at) > 4 * 864e5),
    )
    .map(x => ({
      title: cut(x.title.replace(/\s+/g, " ").trim(), 200),
      url: x.url,
      outlet: String(x.provider_name || new URL(x.url).hostname.replace(/^www\./, "")).slice(0, 60),
      accounts: (x.history || []).slice(0, 2).reduce((n, h) => n + (+h.accounts || 0), 0),
    }))
    .filter(x => x.title)
    .sort((a, b) => b.accounts - a.accounts)
    .filter(
      (x, i, l) =>
        l.findIndex(y => new URL(y.url).pathname === new URL(x.url).pathname) === i ||
        new URL(x.url).pathname.length < 9,
    );
}
export const shared = async () => parseShared(await getJSON("https://mastodon.social/api/v1/trends/links?limit=20"));
/** Topics taking off on Bluesky, leaving out entertainment, sport and memes. */
export function parseTrends(list) {
  return (Array.isArray(list) ? list : [])
    .filter(
      t =>
        typeof t?.displayName === "string" &&
        /^\/profile\/[\w:.-]+\/feed\/[\w-]+$/.test(t.link) &&
        !/^(entertainment|culture|sports|video-games|music)$/.test(t.category),
    )
    .map(t => ({
      name: cut(t.displayName, 100),
      about: cut(String(t.description || ""), 200),
      posts: +t.postCount || 0,
      since: utc(t.startedAt),
      hot: t.status === "hot",
      url: "https://bsky.app" + t.link,
    }));
}
export const trends = async () => parseTrends((await getJSON(BSKY + "app.bsky.unspecced.getTrends?limit=25")).trends);
export async function searchPosts(q, limit = 12) {
  const d = await getJSON(
    `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&sort=latest&limit=${limit}`,
  );
  return d.posts.map(p => ({
    text: cut((p.record.text || "").replace(/\s+/g, " "), 260),
    who: p.author.displayName || p.author.handle,
    time: utc(p.indexedAt),
    url: link(p.author.did, p.uri.split("/").pop()),
  }));
}
/** Posts per minute for each tracked word, from how quickly the latest 40 arrived. */
export async function chatter() {
  const out = {};
  for (const term of CHATTER) {
    const p = await searchPosts(term.includes(" ") ? `"${term}"` : term, 40);
    if (p.length < 5) {
      out[term] = 0;
      continue;
    }
    out[term] = p.length / Math.max(0.05, (Date.now() - Math.min(...p.map(x => x.time))) / 6e4);
  }
  return out;
}
/* ---------- Pentagon pizza chatter ---------- */
/** The sites that tracked pizza shops near the Pentagon are gone, so this counts posts about it instead. */
export function pizzaCount(recent, older, now = Date.now()) {
  const on = p => /pizza/i.test(p.record.text) && /pentagon|index|tracker/i.test(p.record.text);
  const age = p => (now - Date.parse(p.indexedAt)) / 864e5;
  const perDay = Array(14).fill(0);
  recent.filter(on).forEach(p => {
    const d = Math.floor(age(p));
    if (d >= 0 && d < 14) perDay[13 - d]++;
  });
  const old = older.filter(on);
  const span = old.length ? Math.max(...old.map(age)) - 14 : 0;
  const usual = Math.max(0.5, span > 0 ? old.length / span : 0);
  const today = perDay[13];
  return {
    perDay,
    today,
    usual,
    ratio: today / usual,
    level: today < 3 || today / usual < 3 ? 0 : today / usual < 10 ? 1 : 2,
  };
}
export async function pizza() {
  const get = x =>
    getJSON("https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=pentagon%20pizza&sort=latest&limit=100" + x).then(
      d => d.posts || [],
    );
  const edge = encodeURIComponent(new Date(Date.now() - 14 * 864e5).toISOString());
  const recent = await get("&since=" + edge);
  const older = await get("&until=" + edge);
  return pizzaCount(recent, older);
}
