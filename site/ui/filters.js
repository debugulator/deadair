import { S, D, now } from "../core/state.js";
/** Did this happen inside the chosen time range, as of the moment being shown? */
export function inTime(e, n = now(), span = S.win * 36e5) {
  const ok = t => t <= n && n - t < span;
  return e.items ? e.items.some(i => ok(i.time)) : e.ongoing ? (e.began ?? 0) <= n : ok(e.time);
}
/** Events that match every filter, most serious and newest first. */
export const shown = () =>
  D.events
    .filter(e => S.cats.includes(e.cat) && e.sev >= S.sev && inTime(e))
    .sort((a, b) => b.sev - a.sev || (a.ongoing ? 1 : 0) - (b.ongoing ? 1 : 0) || b.time - a.time);
