// Links to a particular view, kept in the part of the address after #.
import { SECTIONS } from "../config.js";
import { S, D, on } from "../core/state.js";
import * as details from "./details.js";
import { explain } from "./explainer.js";
import { change } from "./actions.js";

let pending = null;
let askHow = null;
/** Read the address: a section, something to open, or the ratings explainer. */
export const readHash = () => {
  let h = "";
  try {
    h = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* broken link */
  }
  const m = h.match(/^how(?::(country:[A-Z]{2}|region:[^:]{1,40}))?$/);
  if (m) askHow = { r: m[1] || "", until: Date.now() + 20000 };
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
export function follow() {
  on("route", () => {
    if (!pending)
      history.replaceState(
        null,
        "",
        details.ref ? "#" + encodeURIComponent(details.ref) : location.pathname + location.search,
      );
  });
  addEventListener("hashchange", () => {
    readHash();
    tryPending();
    change();
  });
}
