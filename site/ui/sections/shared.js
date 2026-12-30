// What the sections share, including what someone has typed or ticked but not saved.
import { D } from "../../core/state.js";
import { plural } from "../../core/time.js";

export const local = { q: "", watchOnly: false, place: "", placing: false, locating: false, placeMsg: "" }; // things that don't need saving
export const go = b =>
  b.cc
    ? "country:" + b.cc
    : b.plant
      ? "plant:" + b.plant
      : b.id?.startsWith("quiet:")
        ? "quiet:" + b.id
        : b.id
          ? "event:" + b.id
          : null;
/** One line on what a provider says about itself. */
export const own = (id, name) => {
  const o = D.official[id];
  if (!o) return "";
  if (!o.readable)
    return o.failed
      ? "Their status page can't be reached right now"
      : "Their status page can't be read from a web page";
  const n = Object.keys(o.regions).length;
  return n ? `They list open problems in ${plural(n, "region")}` : "They report no problems";
};
