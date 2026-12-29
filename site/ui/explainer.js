// The window that shows how ratings work, with a live example.
import { D } from "../core/state.js";
import { render } from "../core/html.js";
import { loadRegional } from "../feeds/local.js";
import { judge } from "../intel/pipeline.js";
import { dialog, toast } from "./dialogs.js";
import * as rules from "./how.js";

const $ = s => document.querySelector(s);
let ref = ""; // the country or region used as the example
/** Redraw the example, if the window is open. */
export function explained() {
  if (!$("#dlg").open || !$("#howeg")) return;
  if (document.activeElement?.dataset.local !== "how") render($("#howpick"), rules.picker(ref));
  render($("#howeg"), rules.example(ref));
}
/** Open it on a country or region, or on the highest rated one. */
export function explain(r) {
  ref = r || rules.subject()?.ref || "";
  dialog("How ratings work", rules.how());
  if (ref.startsWith("region:") && !D.regional.length) withRegions();
  else explained();
  $("#dlg").scrollTop = 0;
}
export function pick(r) {
  ref = r;
  render($("#howeg"), rules.example(ref));
}
export const withRegions = () =>
  loadRegional().then(
    () => {
      judge();
      explained();
    },
    () => toast("Regions can't be loaded right now"),
  );
