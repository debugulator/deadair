// The Countries section.
import { S, D, waiting } from "../../core/state.js";
import { html } from "../../core/html.js";
import { plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import * as an from "../../intel/analysis.js";
import { SIGNS } from "../../intel/home.js";
import { summary } from "../../intel/blueprint.js";
import { divide } from "../map.js";
import { seg, riskRow, empty, homeRow, regionRow, planCard } from "../parts.js";
import { local } from "./shared.js";

export function countries() {
  const tab = S.tabs.countries;
  const bar = html`<div class="bar">
    ${seg(
      "tabs.countries",
      tab,
      [
        ["risk", "Risk"],
        ["activity", "Actions abroad"],
        ["home", "At home"],
      ],
      "Show",
    )}
  </div>`;
  const pick = html`<label class="opt"
    ><input type="checkbox" data-local="watchOnly" ${local.watchOnly ? "checked" : ""} />Only my watchlist</label
  >`;
  const keep = cc => !local.watchOnly || S.watch.includes(cc);
  if (tab === "risk") {
    const cut = S.split ? divide().split : new Set();
    const l = [...D.ratings.filter(r => !cut.has(r.cc)), ...(cut.size ? D.regional.filter(r => cut.has(r.cc)) : [])]
      .filter(r => r.level.sev && keep(r.cc))
      .sort((a, b) => b.score - a.score)
      .slice(0, 200);
    return html`${bar}
      <div class="bar">
        ${seg(
          "split",
          S.split,
          [
            [false, "Countries"],
            [true, "Regions"],
          ],
          "Rate by",
        )}
      </div>
      <p class="meta">
        How dangerous things look inside each
        ${cut.size ? "region, or each country where little is known by region" : "country"}, from 0 to 100.
      </p>
      ${pick}${l.length ? l.map(r => (r.id ? regionRow(r) : riskRow(r))) : empty(waiting("wars", "wiki") ? "Working out ratings." : "No rated countries here.")}<button
        class="link"
        data-do="how"
      >
        How ratings work
      </button>`;
  }
  if (tab === "home") {
    const l = D.home.filter(h => keep(h.cc));
    return html`${bar}
      <p class="meta">
        Any government can turn on its own people. These are the warning signs reported in the past 14 days, judged by
        the same rules for every country, including yours. The US also has a tracker of lasting policies, which other
        countries don't, so it can score higher for the same behaviour.
      </p>
      <details class="plain">
        <summary>The five signs</summary>
        <dl>
          ${Object.values(SIGNS).map(
            s =>
              html`<dt>${s.name}</dt>
                <dd>${s.what}</dd>`,
          )}
        </dl>
        <p class="meta">
          More signs together matter more than many reports of one. Some, like a curfew, can be justified. No signs can
          also mean nobody is able to report them.
        </p>
      </details>
      ${pick}${l.length ? l.map(homeRow) : empty(waiting("wiki", "news") ? "Reading reports." : "No warning signs reported.")}${planCard(summary(D.blueprint))}`;
  }
  const l = D.activity.filter(a => keep(a.cc) && (a.out || a.diplomatic || a.incidents || a.odds.length));
  return html`${bar}
    <p class="meta">
      What each government is reported to have done to others in the past 7 days, whoever started it and whether or not
      it was justified.
    </p>
    ${pick}${l.length ? l.map(a => html`<button class="act" data-open="country:${a.cc}"><strong>${a.name}</strong><b>${a.out || ""}</b><span>${a.out ? html`${plural(a.out, "event")}, acting against ${a.targets.map(t => (t.startsWith("g:") ? t.slice(2) : ctry.get(t.slice(2))?.name)).join(", ")}.` : ""} ${a.diplomatic ? plural(a.diplomatic, "diplomatic report") + "." : ""} ${a.incidents ? plural(a.incidents, "airspace or border incident") + "." : ""} ${a.in ? `On the receiving end of ${a.in}.` : ""}</span>${a.odds.slice(0, 2).map(m => html`<small>${an.pct(m.p)} odds: ${m.title}</small>`)}</button>`) : empty(waiting("wiki", "news") ? "Reading reports." : "No reported actions.")}`;
}
