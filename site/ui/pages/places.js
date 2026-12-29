// Nuclear plants and shipping chokepoints.
import { SEV } from "../../config.js";
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { eventRow, market, quietRow } from "../parts.js";
import { part } from "./shared.js";

export function plantPage(id) {
  const p = D.plants.find(x => x.id === id);
  if (!p) return null;
  const n = D.near.find(x => x.plant.id === id);
  return {
    title: p.name + " nuclear plant",
    at: p,
    fly: [p, 6],
    color: n ? SEV[3].color : "var(--ok)",
    save: { place: ctry.get(p.cc)?.name || "" },
    country: p.cc,
    sub: `${ctry.get(p.cc)?.name || ""}, ${p.mw.toLocaleString()} megawatts`,
    body: html`${
        n
          ? html`${
              n.hits.length
                ? html`<h3>Danger nearby</h3>
                    ${n.hits.map(
                      h =>
                        html`<p class="alarm">${h.d} km away</p>
                          ${eventRow(h.e)}`,
                    )}`
                : ""
            }${n.dark.map(d => quietRow(d.q))}`
          : html`<p>No conflict, strong earthquake, storm or flood reported nearby in the past 3 days.</p>`
      }
      <p class="meta">
        This only measures distance to reported events. It says nothing about the state of the plant. Locations come
        from the World Resources Institute's 2021 database, so some plants may have closed since.
      </p>`,
  };
}
export function chokePage(name) {
  const c = D.chokes.find(x => x.name === name);
  if (!c) return null;
  return {
    title: c.name,
    at: c,
    fly: [c, 4.5],
    color: c.sev ? SEV[c.sev].color : "var(--ok)",
    save: { place: "Shipping chokepoint" },
    sub: c.reports
      ? `${plural(c.reports, "conflict event")} within 450 km in 7 days`
      : "No conflict reported within 450 km in 7 days",
    body: html`${c.hits.map(h => html`${eventRow(h.e)}`)}${part("odds", "Betting odds", c.odds.length ? c.odds.map(market) : "", c.odds.length || "")}
      <p class="meta">
        One of the narrow waterways that much of the world's trade and oil passes through. This looks at nearby
        conflict, not at actual ship traffic.
      </p>`,
  };
}
