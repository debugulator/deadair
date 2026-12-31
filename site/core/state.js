// One place for settings (S), live data (D) and feed health. Everything saved on the device is checked before it's used.
import { CATS, SECTIONS, LAYERS, SHADES } from "../config.js";

export const store = {
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* private window or full */
    }
  },
};
export const WINDOWS = [24, 72, 168, 720];
const some = (v, allowed, d) => (Array.isArray(v) ? [...new Set(v)].filter(x => allowed.includes(x)) : d);
const one = (v, allowed, d) => (allowed.includes(v) ? v : d);
const yes = (v, d) => (typeof v === "boolean" ? v : d);
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const cleanCase = v =>
  (Array.isArray(v) ? v : [])
    .filter(x => x && typeof x === "object")
    .slice(0, 200)
    .map(x => ({
      id: str(x.id, 300),
      title: str(x.title, 300),
      place: str(x.place, 200),
      url: str(x.url, 600),
      note: str(x.note, 4000),
      time: Number.isFinite(x.time) ? x.time : null,
      saved: Number.isFinite(x.saved) ? x.saved : Date.now(),
    }))
    .filter(x => x.id && x.title);
/** The layers someone chose, plus any that have been added since and are on by default. */
function layersOf(v) {
  const all = Object.keys(LAYERS);
  const standard = all.filter(k => LAYERS[k].on);
  if (!Array.isArray(v.layers)) return standard;
  const known = Array.isArray(v.known) ? v.known : all.filter(k => k !== "waters"); // settings saved before this was tracked
  return [...some(v.layers, all, standard), ...standard.filter(k => !known.includes(k) && !v.layers.includes(k))];
}
/** The event types someone left on, plus any added since. */
function catsOf(v) {
  const all = Object.keys(CATS);
  if (!Array.isArray(v.cats)) return all;
  const known = Array.isArray(v.knownCats) ? v.knownCats : all.filter(k => k !== "heat"); // settings saved before this was tracked
  return [...some(v.cats, all, all), ...all.filter(k => !known.includes(k) && !v.cats.includes(k))];
}
/** The place someone chose for "Near you". It's kept on this device and never put in a link. */
export const cleanPlace = p =>
  p && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && /^[A-Z]{2}$/.test(p.cc) && typeof p.name === "string"
    ? { lat: +p.lat, lon: +p.lon, cc: p.cc, name: p.name.slice(0, 60), found: p.found === true }
    : null;
/** Settings from storage, with anything unexpected replaced by its default. */
export function clean(v) {
  v = v && typeof v === "object" ? v : {};
  return {
    section: one(v.section, Object.keys(SECTIONS), "overview"),
    tabs: {
      digest: one(v.tabs?.digest, ["near", "top", "places", "changes"], "top"),
      countries: one(v.tabs?.countries, ["risk", "activity", "home"], "risk"),
      feed: one(v.tabs?.feed, ["breaking", "news", "trending", "events", "odds"], "breaking"),
      network: one(v.tabs?.network, ["quiet", "services"], "quiet"),
    },
    win: one(v.win, WINDOWS, 72),
    sev: one(v.sev, [1, 2, 3], 1),
    cats: catsOf(v),
    knownCats: Object.keys(CATS),
    layers: layersOf(v),
    known: Object.keys(LAYERS), // so a layer added later can be told from one somebody switched off
    shade: one(v.shade, Object.keys(SHADES), "risk"),
    only: yes(v.only, true),
    alerts: yes(v.alerts, false),
    panel: yes(v.panel, true),
    split: yes(v.split, false),
    strip: yes(v.strip, true),
    watch: (Array.isArray(v.watch) ? v.watch : []).filter(c => /^[A-Z]{2}$/.test(c)).slice(0, 60),
    cases: cleanCase(v.cases),
    place: cleanPlace(v.place),
  };
}
export const S = clean(store.get("deadair", {}));
export const save = () => store.set("deadair", S);
export const D = {
  feeds: {},
  reports: { wiki: [], news: [] },
  events: [],
  drops: [],
  pops: [],
  regions: [],
  quiet: [],
  wars: {},
  services: [],
  space: null,
  markets: [],
  pizza: null,
  chat: {},
  advice: {},
  travel: null,
  official: {},
  stories: [],
  shared: [],
  trends: [],
  rising: [],
  plants: [],
  ratings: [],
  regional: [],
  deaths: null,
  blueprint: null,
  links: [],
  activity: [],
  home: [],
  near: [],
  chokes: [],
  brief: [],
  check: null,
  offline: false,
  here: null,
};
/** When set, the map shows the world as it was at this moment instead of live. */
export const T = { at: null };
export const now = () => T.at ?? Date.now();

const subs = {};
export const on = (name, fn) => (subs[name] ??= []).push(fn);
/** Tell everyone listening. If one of them fails, the rest still hear about it. */
export const emit = (name, x) =>
  (subs[name] || []).forEach(fn => {
    try {
      fn(x);
    } catch (e) {
      console.error(name, e);
    }
  });

/** Whether a feed or calculation is working and has something to say. */
export const fine = h => h.state === "good" && !h.odd;
/** Seconds until a feed is asked again. After one failure it's soon, in case that was a blip. A source that keeps failing is asked less and less, down to every half hour, so it can recover. */
export const wait = (every, fails) =>
  !fails ? every : fails <= 4 ? Math.min(every, 20 * 2 ** fails) : Math.max(every, Math.min(1800, every * (fails - 3)));
export const HEALTH = {};
const usual = store.get("usual", {}); // feed -> about how many items it normally sends
/** A feed that answers with nothing looks healthy, and its silence looks like calm. Says so when one that normally sends plenty suddenly sends none. */
export function size(id, got, known = usual) {
  const n = Array.isArray(got) ? got.length : got;
  if (!Number.isFinite(n)) return {};
  const was = Number.isFinite(known[id]) ? known[id] : 0;
  known[id] = n ? (was ? was * 0.9 + n * 0.1 : n) : was * 0.97; // if it stays empty for hours, that becomes normal
  return { n, odd: !n && was >= 10 ? "Answered, but with nothing in it" : "" };
}
/** Set up a feed. run() can return what it got, or how many, so that a sudden silence is noticed. */
export function feed(id, name, every, run, whenHidden = true) {
  HEALTH[id] = { name, state: "wait", every };
  let fails = 0;
  const go = async () => {
    // In a background tab, feeds rest until someone comes back. The ones that alerts need carry on if alerts are switched on.
    if (document.hidden && !(whenHidden && S.alerts))
      return document.addEventListener("visibilitychange", go, { once: true });
    try {
      const got = await run();
      fails = 0;
      Object.assign(HEALTH[id], { state: "good", at: Date.now(), why: "", ...size(id, got) });
      store.set("usual", usual);
    } catch (e) {
      fails++;
      console.debug(id, e);
      Object.assign(HEALTH[id], { state: "bad", why: e.message });
    }
    emit("health");
    emit("data");
    setTimeout(go, wait(every, fails) * (950 + Math.random() * 100));
  };
  go();
}
export const waiting = (...ids) => ids.some(i => !HEALTH[i] || HEALTH[i].state === "wait");
export const dead = (...ids) => ids.every(i => HEALTH[i]?.state === "bad");
