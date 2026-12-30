// Links to a particular view, kept in the part of the address after #.
import { SECTIONS } from "../config.js";
import { S, D, on } from "../core/state.js";
import * as details from "./details.js";
import { explain } from "./explainer.js";
import { change } from "./actions.js";

let pending = null;
let askHow = null;
/** Read the address: a section, the digest, something to open, or the ratings explainer. */
export const readHash = () => {
  let h = "";
  try {
    h = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* broken link */
  }
  const m = h.match(/^how(?::(country:[A-Z]{2}|region:[^:]{1,40}))?$/);
  const day = h.match(/^digest(?::(near|top|places|changes))?$/);
  if (day) {
    S.section = "digest";
    S.tabs.digest = day[1] || "top"; // the plain address always means the first tab, whatever this visitor last used
  } else if (m) askHow = { r: m[1] || "", until: Date.now() + 20000 };
  else if (h.startsWith("s:") && Object.hasOwn(SECTIONS, h.slice(2))) {
    S.section = h.slice(2);
    S.panel = true;
  } else if (/^(country|region|plan|soe|story|event|quiet|node|plant|choke|link|g):.{1,300}$/.test(h))
    pending = { r: h, until: Date.now() + 60000 };
};
/** Open what the address asked for, once its data has arrived. Gives up after a minute. */
export const tryPending = () => {
  if (askHow !== null && (D.ratings.length > 5 || Date.now() > askHow.until)) {
    const r = askHow.r;
    askHow = null;
    explain(r);
  }
  if (!pending) return;
  if (details.openRef(pending.r) || Date.now() > pending.until) pending = null;
};
/** The address of what's on screen: whatever is open, or the digest and its tab. */
const here = () =>
  details.ref
    ? "#" + encodeURIComponent(details.ref)
    : S.section === "digest"
      ? "#digest" + (S.tabs.digest === "top" ? "" : ":" + S.tabs.digest)
      : location.pathname + location.search;
export function follow() {
  const sync = () => pending || history.replaceState(null, "", here());
  on("route", sync);
  on("view", () => (S.section === "digest" || location.hash.startsWith("#digest")) && sync());
  addEventListener("hashchange", () => {
    const was = S.section + S.tabs[S.section];
    readHash();
    if (was !== S.section + S.tabs[S.section]) document.querySelector("#body").scrollTop = 0;
    tryPending();
    change();
  });
}
