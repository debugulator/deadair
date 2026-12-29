// Builds site/data/blueprint.json: how much of Project 2025 two public trackers say has been carried out.
// Only facts are kept (goal, agency, status, date), with links back. Their notes and commentary stay on their sites.
import { get, cells, publish, direct } from "./lib.mjs";
import { MATCH } from "../site/intel/blueprint.js";

const FIRST = "https://www.project2025.observer/en";
const SECOND = "https://docs.google.com/spreadsheets/d/1n0xtOFS-7vRfUU-sr4ZNURrSNJO-fNlG";
const GOOGLE = ["docs.google.com", ".googleusercontent.com"];
const STATUS = { NOT_STARTED: 0, IN_PROGRESS: 1, COMPLETED: 2 };
const text = (s, n) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);

/** Find the list of goals inside the first tracker's page, which carries its data in script tags. */
export function goals(page) {
  let s = "";
  for (const [, a] of page.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)\s*<\/script>/g))
    try {
      const x = JSON.parse(a);
      if (typeof x[1] === "string") s += x[1];
    } catch {
      /* not data */
    }
  const from = s.indexOf('"objectives":[{"id"') + 13;
  if (from < 13) throw new Error("the first tracker's page has changed");
  let depth = 0;
  let quoted = false;
  let i = from;
  for (; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) break;
  }
  return JSON.parse(s.slice(from, i + 1));
}
export function slim(list) {
  const subjects = [];
  const index = name => {
    const i = subjects.indexOf(name);
    return i < 0 ? subjects.push(name) - 1 : i;
  };
  let updated = "";
  const out = list
    .filter(g => /^[a-z0-9]{10,40}$/.test(g.id) && g.progress in STATUS)
    .map(g => {
      const day = /^\d{4}-\d\d-\d\d/.exec(g.dateCompleted || "")?.[0] || "";
      for (const d of [day, /^\d{4}-\d\d-\d\d/.exec(g.contentUpdatedAt || "")?.[0] || ""]) if (d > updated) updated = d;
      return [
        g.id,
        text(g.agency, 80),
        text(g.objective, 220),
        STATUS[g.progress],
        day,
        (g.subjects || []).map(x => index(text(x.name, 40))),
        g.courtOrders?.length || g.courtOrders === true ? 1 : 0,
      ];
    });
  return { updated, subjects, goals: out };
}

/** One agency's tab of the second tracker: how many proposals, and the furthest each has got. */
export function agency(csv) {
  const l = [...cells(csv)];
  const top = l.findIndex(r => r.some(c => /^TRUMP COMPLETED$/i.test(c.trim())));
  if (top < 0) return null;
  const col = re => l[top].findIndex(c => re.test(c.trim()));
  const at = [/^PROPOSAL$/i, /^TRUMP COMPLETED$/i, /^TRUMP ATTEMPTED$/i, /^TRUMP PROPOSED$/i].map(col);
  if (at.includes(-1)) return null;
  const name = text(
    l
      .flat()
      .find(c => /Chapter \d+:/.test(c))
      ?.replace(/^.*Chapter \d+:\s*(U\.S\. )?/, ""),
    80,
  );
  const n = [0, 0, 0, 0];
  for (const r of l.slice(top + 1)) {
    const [goal, ...steps] = at.map(i => (r[i] || "").trim());
    if (goal.length < 8) continue;
    n[0]++;
    const k = steps.findIndex(Boolean);
    if (k >= 0) n[k + 1]++;
  }
  return name && n[0] ? [name, ...n] : null;
}

/** The total its authors give on the front page, such as "(283) of the 532 proposals". */
export const stated = csv => {
  const m = /\(([\d,]+)\) of the ([\d,]+) proposals/.exec(csv.replace(/\s+/g, " "));
  return m ? [m[1], m[2]].map(n => +n.replace(/,/g, "")) : null;
};

export function check(d) {
  const g = d?.goals;
  const a = d?.second?.agencies;
  const word = s => typeof s === "string" && s.length < 230;
  if (
    !Array.isArray(g) ||
    g.length < 200 ||
    !Array.isArray(d.subjects) ||
    !d.subjects.every(word) ||
    !g.every(
      x => x.length === 7 && word(x[1]) && word(x[2]) && [0, 1, 2].includes(x[3]) && x[5].every(i => i in d.subjects),
    )
  )
    throw new Error("the first tracker's data doesn't look right");
  if (
    a &&
    !(a.length >= 15 && a.every(x => word(x[0]) && x.slice(1).every(Number.isInteger) && x[2] + x[3] + x[4] <= x[1]))
  )
    throw new Error("the second tracker's data doesn't look right");
  return d;
}
async function build() {
  const out = slim(goals(await get(FIRST, { hosts: ["www.project2025.observer"], max: 20e6 })));
  try {
    const view = await get(SECOND + "/htmlview", { hosts: GOOGLE, max: 5e6 });
    const tabs = [...new Set([...view.matchAll(/gid(?:=|\\x3d)(\d{3,12})/g)].map(m => m[1]))].slice(0, 40);
    const agencies = [];
    let said = null;
    for (const id of tabs) {
      const csv = await get(`${SECOND}/export?format=csv&gid=${id}`, { hosts: GOOGLE, max: 5e6 });
      const a = agency(csv);
      if (a) agencies.push(a);
      else said ||= stated(csv);
    }
    out.second = { updated: "2026-02", stated: said, agencies };
  } catch (e) {
    console.warn(`::warning::The second tracker couldn't be read (${e.message}).`);
  }
  return out;
}
if (direct(import.meta.url)) {
  const d = await publish("blueprint.json", build, check);
  const n = k => d.goals.filter(g => g[3] === k).length;
  const sum = i => d.second.agencies.reduce((t, a) => t + a[i], 0);
  const gone = d ? Object.keys(MATCH).filter(id => !d.goals.some(g => g[0].startsWith(id))) : [];
  if (gone.length)
    console.warn(`::warning::Goals that count towards the US rating are missing from the tracker: ${gone.join(", ")}`);
  if (d)
    console.log(
      `First tracker: ${d.goals.length} goals, ${n(2)} done, ${n(1)} under way, ${n(0)} not started, updated ${d.updated}.` +
        (d.second
          ? ` Second: ${d.second.agencies.length} agencies, ${sum(1)} proposals, ${sum(2) + sum(3) + sum(4)} acted on. Its authors say ${d.second.stated?.join(" of ") || "nothing"}.`
          : ""),
    );
}
