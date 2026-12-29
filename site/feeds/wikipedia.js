// Wikipedia: the daily log of events, the list of wars, and what people are suddenly reading about.
import { readPage } from "../core/html.js";
import { store } from "../core/state.js";
import { countryByName } from "../core/geo.js";
import { getJSON, pause } from "./http.js";
import { report } from "../core/text.js";

/* ---------- Conflict, from Wikipedia ---------- */

const wiki = page =>
  getJSON(
    `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&redirects=1&maxage=300&smaxage=300&origin=*`,
  ).then(d => {
    if (!d.parse) throw new Error("page missing");
    return readPage(d.parse.text);
  });
const MONTHS = "January February March April May June July August September October November December".split(" ");
export function parseCurrentEvents(doc, day) {
  const out = [];
  let section = "";
  for (const el of doc.querySelector(".current-events-content")?.children || []) {
    if (el.tagName === "P") {
      section = el.textContent.trim();
      continue;
    }
    const kind = /armed conflict/i.test(section)
      ? "conflict"
      : /disaster|accident/i.test(section)
        ? "incident"
        : /law|crime|politic|election|international/i.test(section)
          ? "civic"
          : null;
    if (!kind || el.tagName !== "UL") continue;
    for (const li of el.querySelectorAll("li")) {
      if (li.querySelector("ul")) continue;
      const links = [...li.querySelectorAll('a[href^="http"]')];
      const url = links[0]?.getAttribute("href");
      const outlet = links.map(a => a.textContent.replace(/[()]/g, "").trim()).join(", ");
      links.forEach(a => a.remove());
      const text = li.textContent.replace(/\s+/g, " ").trim();
      const topics = [];
      for (let p = li.parentElement?.closest("li"); p; p = p.parentElement?.closest("li"))
        topics.push(p.querySelector("a")?.textContent || "");
      if (text)
        out.push({
          text,
          url,
          outlet,
          topic: topics[0] || "",
          topics,
          kind,
          time: Math.min(Date.now(), day + 432e5),
          dayOnly: true,
          via: "Wikipedia",
        });
    }
  }
  return out;
}
/** The portal page shows a week: [[midnight UTC, that day's box], ...] */
export const splitDays = doc =>
  [...doc.querySelectorAll(".current-events-content")]
    .map(c => {
      const box = c.parentElement;
      const iso = box?.querySelector(".bday")?.textContent.trim();
      return [/^\d{4}-\d\d-\d\d$/.test(iso || "") ? Date.parse(iso) : NaN, box];
    })
    .filter(([t]) => t);
const slim = l =>
  l.map(({ text, url, outlet, topic, topics, kind, time }) => ({
    text,
    url,
    outlet,
    topic,
    topics: topics.slice(0, 3),
    kind,
    time,
  }));
const readDays = new Map();
/** The past 14 days. Wikipedia allows only about ten page reads at a time, so one page brings the latest week and older days are read once, slowly, then kept on the device. */
export async function currentEvents(onPart) {
  const today = Math.floor(Date.now() / 864e5) * 864e5;
  const kept = store.get("wiki-days", {});
  const all = () => [...readDays.values()].flat().map(report).filter(Boolean);
  for (const [k, l] of Object.entries(kept))
    if (+k > today - 14 * 864e5 && Array.isArray(l) && !readDays.has(+k))
      readDays.set(
        +k,
        l
          .filter(x => typeof x?.text === "string")
          .map(x => ({
            ...x,
            text: x.text.slice(0, 1200),
            topics: Array.isArray(x.topics) ? x.topics.map(String) : [],
            dayOnly: true,
            via: "Wikipedia",
          })),
      );
  for (const k of readDays.keys()) if (k <= today - 14 * 864e5) readDays.delete(k);
  if (readDays.size) onPart?.(all());
  const keep = (t, l) => {
    readDays.set(t, l);
    if (t < today - 2 * 864e5) kept[t] = slim(l);
  };
  const save = () =>
    store.set("wiki-days", Object.fromEntries(Object.entries(kept).filter(([k]) => +k > today - 15 * 864e5)));
  const week = splitDays(await wiki("Portal:Current_events"));
  if (!week.length) throw new Error("page layout changed");
  for (const [t, box] of week) if (t > today - 14 * 864e5 && t <= today + 864e5) keep(t, parseCurrentEvents(box, t));
  save();
  onPart?.(all());
  for (let n = 1; n < 14; n++) {
    const t = today - n * 864e5;
    const d = new Date(t);
    if (readDays.has(t)) continue;
    await pause(1500);
    try {
      keep(
        t,
        parseCurrentEvents(
          await wiki(`Portal:Current_events/${d.getUTCFullYear()}_${MONTHS[d.getUTCMonth()]}_${d.getUTCDate()}`),
          t,
        ),
      );
    } catch {
      break;
    } // the next refresh carries on from here
  }
  save();
  return all();
}
/** Active wars: {country code: {tier, names}}. Only each conflict's main country is used, because the lists also name every country it has spilled into. */
export async function wars() {
  const doc = await wiki("List_of_ongoing_armed_conflicts");
  const out = {};
  doc.querySelectorAll("style,sup").forEach(x => x.remove());
  [...doc.querySelectorAll("table.wikitable")].slice(0, 2).forEach((t, i) =>
    [...t.rows].slice(1).forEach(row => {
      if (row.cells.length < 4) return;
      const name = row.cells[1].querySelector("a")?.textContent || "";
      const list = [...row.cells[3].querySelectorAll("a")].map(a => a.textContent).filter(Boolean);
      const main = [list[0]];
      if (/arab.israeli/i.test(name)) main.push("Palestine");
      if (/russo/i.test(name)) main.push("Russia");
      if (/sahel/i.test(name)) main.splice(0, 1, "Mali", "Burkina Faso", "Niger"); // listed alphabetically there
      for (const n of main) {
        const c = n && countryByName(n);
        if (!c) continue;
        const o = (out[c.cc] ??= { tier: i + 1, names: [] });
        o.tier = Math.min(o.tier, i + 1);
        if (name && name !== "Aftermath") o.names.push(name);
      }
    }),
  );
  if (!Object.keys(out).length) throw new Error("page layout changed");
  return out;
}
/* ---------- What people are suddenly reading about ---------- */
const HOT =
  /\b(war|attack|strikes?|invasion|crisis|missile|nuclear|coup|blockade|earthquake|hurricane|tsunami|terror\w*|bombing|massacre|army|military|regime|protests?|uprising|president of|supreme leader|revolution|outbreak|epidemic)\b/i;
export function risingTopics(today, before) {
  const old = new Map(before.map(a => [a.article, a.views]));
  return today
    .filter(a => !/^(Main_Page|Special:|Wikipedia:|File:|Portal:|Help:)/.test(a.article))
    .map(a => {
      const title = String(a.article).replace(/_/g, " ").slice(0, 120);
      const was = old.get(a.article) || 0;
      return { title, views: a.views, times: was ? a.views / was : null, land: countryByName(title) };
    })
    .filter(
      a =>
        (a.times === null || a.times > 4) &&
        (a.land || HOT.test(a.title)) &&
        !/\((film|TV series|song|album|band|video game)|\bfilm\)/i.test(a.title),
    )
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);
}
export async function rising() {
  const top = n =>
    getJSON(
      "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/" +
        new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, "/"),
    ).then(d => d.items[0].articles);
  let n = 1;
  let a;
  try {
    a = await top(1);
  } catch {
    a = await top((n = 2));
  }
  return risingTopics(a, await top(n + 7));
}
