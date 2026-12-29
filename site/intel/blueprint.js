// Sums for the Project 2025 trackers. Shown beside the ratings and never part of them, because no other country has a list like it.
const DAY = 864e5;
/** Share carried out, counting goals under way as half, which is how the tracker itself does it. */
export const share = l => l.length ? l.reduce((n, g) => n + g[3] / 2, 0) / l.length : 0;
const count = l => ({ all: l.length, done: l.filter(g => g[3] === 2).length, going: l.filter(g => g[3] === 1).length, share: share(l) });
function by(goals, keys) {
  const m = new Map(); for (const g of goals) for (const k of keys(g)) m.has(k) ? m.get(k).push(g) : m.set(k, [g]);
  return [...m].map(([name, l]) => ({ name, ...count(l) })).sort((a, b) => b.all - a.all || a.name.localeCompare(b.name));
}
export function summary(d, now = Date.now()) {
  if (!d?.goals?.length) return null; const { goals, subjects } = d, dated = goals.filter(g => g[3] === 2 && g[4]).sort((a, b) => a[4].localeCompare(b[4])), months = [];
  if (dated.length) for (let [y, m] = dated[0][4].split("-").map(Number), end = d.updated.slice(0, 7); ;) { const k = `${y}-${String(m).padStart(2, "0")}`; months.push({ t: Date.UTC(y, m - 1, 1), n: dated.filter(g => g[4].slice(0, 7) <= k).length }); if (k >= end || months.length > 120) break; if (++m > 12) { m = 1; y++; } }
  return { ...count(goals), court: goals.filter(g => g[6]).length, updated: Date.parse(d.updated), months, latest: dated.slice(-8).reverse(), lately: dated.filter(g => Date.parse(d.updated) - Date.parse(g[4]) < 90 * DAY).length,
    agencies: by(goals, g => [g[1]]), subjects: by(goals, g => g[5].map(i => subjects[i])), stale: now - Date.parse(d.updated) > 60 * DAY,
    second: d.second && { updated: d.second.updated, stated: d.second.stated, all: d.second.agencies.reduce((n, a) => n + a[1], 0), done: d.second.agencies.reduce((n, a) => n + a[2], 0), acted: d.second.agencies.reduce((n, a) => n + a[2] + a[3] + a[4], 0), agencies: d.second.agencies } };
}
