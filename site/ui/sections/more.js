// The Links and Case file sections.
import { S, D, waiting } from "../../core/state.js";
import { html } from "../../core/html.js";
import { stamp } from "../../core/time.js";
import { graph } from "../graph.js";
import { linkRow, empty } from "../parts.js";
import { local } from "./shared.js";

export function links() {
  const top = D.links.slice(0, 22);
  if (!top.length)
    return empty(waiting("wiki", "news") ? "Reading reports." : "No clear links in the past 7 days of reports.");
  return html`<p class="meta">
      Who is reported to be acting against whom, past 7 days. Software reads each report to work this out, so open a
      link to see its sources before relying on it.
    </p>
    ${graph(top, local.link)}
    <div class="keys">
      <span class="t-attack"><i></i>Attack</span><span class="t-clash"><i></i>Clash</span
      ><span class="t-diplomatic"><i></i>Diplomatic</span><span class="t-incident"><i></i>Incident</span>
    </div>
    ${D.links.map(linkRow)}`;
}
export function cases() {
  return html`<p class="meta">
      Save anything you want to keep: open it and press Save. Items and notes stay on this device and are never sent
      anywhere.
    </p>
    <div class="bar">
      <button class="btn solid" data-do="report-copy">Copy situation report</button
      ><button class="btn" data-do="report-save">Download it</button>
    </div>
    <p class="meta">The report covers your watchlist, the top risks, quiet spots, odds and everything saved here.</p>
    ${S.cases.length ? S.cases.map(c => html`<article class="case"><button class="pin big" data-open="${c.id}">${c.title}</button><small>${c.place}${c.place ? ", " : ""}saved ${stamp(c.saved)}</small><textarea data-note="${c.id}" rows="2" maxlength="4000" placeholder="Add a note" aria-label="Note on ${c.title}">${c.note}</textarea><button class="link" data-do="case-drop" data-val="${c.id}">Remove</button></article>`) : empty("Nothing saved yet.")}${S.cases.length > 1 ? html`<button class="link" data-do="case-clear">Remove everything</button>` : ""}`;
}
