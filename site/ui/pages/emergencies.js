// Every state of emergency in the US and Canada.
import { SEV } from "../../config.js";
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ext, soeRow, declared } from "../parts.js";

export function soePage() {
  const all = declared();
  const on = all.filter(e => !e.declared.ended);
  const list = (l, name) =>
    l.length
      ? html`<h3>${name}</h3>
          ${l.map(soeRow)}`
      : "";
  const pick = (cc, local) => on.filter(e => e.cc === cc && e.declared.local === local);
  if (!all.length)
    return D.feeds.declared
      ? {
          title: "States of emergency",
          sub: "None found in the US or Canada",
          color: "var(--line)",
          save: null,
          body: "",
        }
      : null;
  return {
    title: "States of emergency",
    sub: `${on.length} in force in the US and Canada`,
    color: SEV[2].color,
    save: { place: "US and Canada" },
    body: html`${list(pick("US", false), "US states")}${list(pick("CA", false), "Canadian provinces and territories")}${list([...pick("US", true), ...pick("CA", true)], "Local emergencies")}${list(
        all.filter(e => e.declared.ended),
        "Lifted in the past three days",
      )}
      <p class="meta">
        No agency publishes one list of these, so software finds them in news articles and government pages people link
        to. A declaration needs a trusted site or two separate ones behind it. Some will be missing, and some may have
        ended without a headline. Without news, storms drop off after 14 days and others after 30.
      </p>
      <p>${ext("https://www.fema.gov/disaster/declarations", "FEMA's list of federal declarations", "go")}</p>`,
  };
}
