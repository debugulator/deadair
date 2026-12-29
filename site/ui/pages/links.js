// Who is acting against whom, and armed groups.
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { when, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { actor } from "../../intel/relations.js";
import { linkRow, linkText, report } from "../parts.js";
import { posts } from "./shared.js";

export function linkPage(id) {
  const l = D.links.find(x => x.id === id);
  if (!l) return null;
  const a = actor(l.from);
  const b = actor(l.to);
  const back = D.links.filter(x => x.from === l.to && x.to === l.from);
  return {
    title: linkText(l),
    link: id,
    frame: [a, b],
    color: { attack: "#ff6b6b", clash: "#ff9d3d", diplomatic: "#8fc3e8", incident: "#e3d27a" }[l.type],
    save: { place: plural(l.n, "event") },
    sub: `${plural(l.n, "event")} in 7 days, latest ${when(l.items.reduce((x, y) => (y.time > x.time ? y : x)))}`,
    body: html`<p class="pair">
        ${[a, b].map(x => (x.group ? html`<button class="btn" data-open="${x.id}">${x.name}</button>` : html`<button class="btn" data-open="country:${x.cc}">${x.name}</button>`))}
      </p>
      ${
        back.length
          ? html`<h3>The other way</h3>
              ${back.map(linkRow)}`
          : ""
      }
      <h3>Reports behind this</h3>
      ${l.claims ? html`<p class="meta">${l.claims === l.n ? (l.n === 1 ? "This report passes" : "All of these pass") + " on accusations or claims, not established facts." : `${l.claims} of ${l.items.length} reports pass on accusations or claims, not established facts.`}</p>` : ""}
      <ul class="reports">
        ${l.items
          .sort((x, y) => y.time - x.time)
          .slice(0, 25)
          .map(report)}
      </ul>
      <p class="meta">
        Software read these to work out who acted against whom. Check the wording before relying on it.
      </p>`,
  };
}
export function gPage(name) {
  const id = "g:" + name;
  const g = actor(id);
  if (!g) return null;
  const mine = D.links.filter(l => l.from === id || l.to === id);
  return {
    title: g.name,
    actors: [id],
    fly: [g, 3.6],
    color: "var(--line)",
    country: g.cc,
    sub: `Armed group, based mainly in ${ctry.get(g.cc)?.name}`,
    body: html`${mine.length ? mine.map(linkRow) : html`<p class="meta">No reported actions in the past 7 days.</p>`}${posts(g.name)}`,
  };
}
