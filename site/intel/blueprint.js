// Sums for the Project 2025 trackers, and the few goals that are also warning signs.
import { DAY } from "../core/time.js";
/**
 * Goals that fit one of the five warning signs in home.js, chosen by hand. The test for each was: would this count if any other government did it?
 * That means muzzling the press, or removing checks on the leader. Ordinary policy doesn't count, however disputed: tax, energy, schools, abortion,
 * border rules, budget cuts and withdrawing from treaties are all left out.
 */
export const MATCH = {
  "2d460b19": "silence", // ends the editorial independence of state-funded broadcasters
  ee5b2bd7: "silence", // makes it easier to subpoena journalists
  "84b61323": "grip", // drops prosecutions that go against the administration
  "9e7cc183": "grip", // claims power to fire the heads of independent agencies
  ba6bda3a: "grip", // puts independent agencies' rules under the White House
  "2ff2c33c": "grip", // gives appointees control of money Congress has approved
  "3ee75d7d": "grip", // aligns the civil service with the president alone
  c14c64d6: "grip", // makes career civil servants easier to fire
  "6c945f2d": "grip", // closes the civil rights watchdog at Homeland Security
  "3e63d192": "grip", // closes the watchdog for immigration detention
};
/** Matching goals that have been acted on, ready for pressure(). Ones under way count half. */
export function lasting(d) {
  return (d?.goals || [])
    .filter(g => g[3] > 0 && Object.hasOwn(MATCH, g[0].slice(0, 8)))
    .map(g => ({
      cc: "US",
      k: MATCH[g[0].slice(0, 8)],
      weight: g[3] / 2,
      item: {
        text: g[2],
        url: "https://www.project2025.observer/en/objective/" + encodeURIComponent(g[0]),
        outlet: "Project 2025 Tracker",
        time: g[4] ? Date.parse(g[4]) : 0,
        plan: g[3],
      },
    }));
}
/** Share carried out, counting goals under way as half, which is how the tracker itself does it. */
export const share = l => (l.length ? l.reduce((n, g) => n + g[3] / 2, 0) / l.length : 0);
const count = l => ({
  all: l.length,
  done: l.filter(g => g[3] === 2).length,
  going: l.filter(g => g[3] === 1).length,
  share: share(l),
});
function by(goals, keys) {
  const m = new Map();
  for (const g of goals) for (const k of keys(g)) m.has(k) ? m.get(k).push(g) : m.set(k, [g]);
  return [...m]
    .map(([name, l]) => ({ name, ...count(l) }))
    .sort((a, b) => b.all - a.all || a.name.localeCompare(b.name));
}
export function summary(d, now = Date.now()) {
  if (!d?.goals?.length) return null;
  const { goals, subjects } = d;
  const dated = goals.filter(g => g[3] === 2 && g[4]).sort((a, b) => a[4].localeCompare(b[4]));
  const months = [];
  if (dated.length)
    for (let [y, m] = dated[0][4].split("-").map(Number), end = d.updated.slice(0, 7); ;) {
      const k = `${y}-${String(m).padStart(2, "0")}`;
      months.push({ t: Date.UTC(y, m - 1, 1), n: dated.filter(g => g[4].slice(0, 7) <= k).length });
      if (k >= end || months.length > 120) break;
      if (++m > 12) {
        m = 1;
        y++;
      }
    }
  return {
    ...count(goals),
    court: goals.filter(g => g[6]).length,
    updated: Date.parse(d.updated),
    months,
    latest: dated.slice(-8).reverse(),
    lately: dated.filter(g => Date.parse(d.updated) - Date.parse(g[4]) < 90 * DAY).length,
    agencies: by(goals, g => [g[1]]),
    subjects: by(goals, g => g[5].map(i => subjects[i])),
    stale: now - Date.parse(d.updated) > 60 * DAY,
    second: d.second && {
      updated: d.second.updated,
      stated: d.second.stated,
      all: d.second.agencies.reduce((n, a) => n + a[1], 0),
      done: d.second.agencies.reduce((n, a) => n + a[2], 0),
      acted: d.second.agencies.reduce((n, a) => n + a[2] + a[3] + a[4], 0),
      agencies: d.second.agencies,
    },
  };
}
