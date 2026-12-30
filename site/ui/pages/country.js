// Everything known about one country.
import { S, D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { end } from "../../intel/analysis.js";
import { SIGNS } from "../../intel/home.js";
import { facts, routes } from "../../feeds/context.js";
import { areas, areasIn } from "../../core/areas.js";
import { summary } from "../../intel/blueprint.js";
import { warningsFor } from "../../intel/travel.js";
import {
  ext,
  eventRow,
  market,
  linkRow,
  report,
  spark,
  quietRow,
  change,
  soeRow,
  declared,
  rated,
  regionRow,
  planCard,
} from "../parts.js";
import { lazy, part, posts, scores } from "./shared.js";

export function countryPage(cc) {
  const c = ctry.get(cc);
  if (!c) return null;
  const r = rated(cc);
  const id = "c:" + cc;
  const a = D.advice[cc];
  const act = D.activity.find(x => x.cc === cc);
  const H = D.home.find(x => x.cc === cc);
  const mine = D.links.filter(l => l.from === id || l.to === id);
  const ev = D.events
    .filter(e => e.cc === cc && (e.ongoing || Date.now() - e.time < 7 * 864e5))
    .sort((x, y) => y.sev - x.sev || y.time - x.time);
  const mk = D.markets.filter(m => m.ccs.includes(cc) || m.actor === cc);
  const q = D.quiet.filter(x => x.cc === cc);
  const f = lazy("facts:" + cc, () => facts(cc));
  const rt = lazy("routes:" + cc, () => routes(cc));
  const F = f.data;
  const R = rt.data || [];
  const fell = R.length > 3 ? 1 - R.at(-1).n / Math.max(...R.slice(0, -1).map(x => x.n)) : 0;
  return {
    title: c.name,
    at: null,
    actors: [id],
    fly: [c, 3.2],
    color: r?.level.sev ? r.level.color : "var(--line)",
    save: { place: r ? `Risk ${r.score} of 100` : "" },
    watch: cc,
    sub: r
      ? `Risk ${r.score} of 100, ${r.level.name.toLowerCase()}, ${change(r.change)}`
      : "Nothing in the feeds suggests a raised risk",
    body: html`${r ? part("why", "Why this rating", scores(r, "country:" + cc)) : ""}
    ${part("warn", "Official travel warnings", (l => (l.length || a ? html`${l.map(w => html`<div class="fed"><strong>${ext(w.url, w.by)}</strong><span>${end(w.words)}</span><small>${w.note ? `Latest change, ${ago(w.changed)}: ${end(w.note)}` : `Updated ${ago(w.changed)}.`}${w.old ? ` This government's list was last published ${ago(Date.parse(w.old))}, so it may be out of date and isn't counted.` : ""}</small></div>`)}${a && a.level === undefined ? html`<p class="meta">Checking the UK's current level.</p>` : ""}` : ""))(warningsFor(cc, D)))}
    ${part(
      "home",
      "What the government is doing at home",
      H
        ? html`${Object.entries(SIGNS).map(
              ([k, s]) =>
                html`<div class="sign${H.signs[k] ? " on" : ""}">
                    <strong>${s.name}</strong><small>${H.signs[k] ? "" : "None reported"}</small>
                  </div>
                  ${
                    H.signs[k]
                      ? html`<ul class="reports">
                          ${H.signs[k]
                            .filter(x => !x.plan)
                            .slice(0, 5)
                            .map(
                              report,
                            )}${H.signs[k].filter(x => x.plan).map(x => html`<li>${ext(x.url, x.text)}<small>${x.outlet}, ${x.plan === 2 ? "carried out" : "under way, counts half"}</small></li>`)}
                        </ul>`
                      : ""
                  }`,
            )}
            <p class="meta">
              Reports from the past 14 days. Software picks them out, so check the
              wording.${H.lasting ? " Policies already in force stay listed until they're reversed. No other country has a tracker like this, so the US can score higher for the same behaviour." : ""}${
                Object.values(H.signs)
                  .flat()
                  .some(x => x.unsure)
                  ? " An internet drop can also be a fault, not a decision."
                  : ""
              }
            </p>`
        : html`<p class="meta">
            None of the five warning signs reported in the past 14 days. That can also mean nobody is able to report
            them.
          </p>`,
      H ? `${H.kinds.length} of 5 signs` : "",
    )}
    ${cc === "US" ? part("plan", "Project 2025", planCard(summary(D.blueprint))) : ""}
    ${part(
      "regions",
      "By region",
      areas
        ? (l =>
            html`${l.slice(0, 8).map(regionRow)}${l.length ? "" : html`<p class="meta">Nothing has been placed in a particular region.</p>`}${
                areasIn(cc).length > 1
                  ? html`<details class="plain">
                      <summary>All ${areasIn(cc).length} regions</summary>
                      <div class="names">
                        ${[...areasIn(cc)].sort((x, y) => x.name.localeCompare(y.name)).map(x => html`<button class="pin" data-open="region:${x.id}">${x.name}</button>`)}
                      </div>
                    </details>`
                  : ""
              }<button class="link" data-do="regions">
                ${S.split ? "Show whole countries on the map" : "Show regions on the map"}
              </button>`)(D.regional.filter(x => x.cc === cc && x.score && !x.blanket))
        : html`<button class="btn" data-do="regions">Break down by region</button>`,
    )}
    ${part(
      "links",
      "Who it's in conflict with",
      mine.length || act
        ? html`${mine.map(linkRow)}${!mine.length ? html`<p class="meta">No reported actions in the past 7 days.</p>` : ""}`
        : "",
      mine.length
        ? plural(
            mine.reduce((n, l) => n + l.n, 0),
            "report",
          )
        : "",
    )}
    ${part("soe", "States of emergency", (l => (l.length ? html`${l.slice(0, 6).map(soeRow)}${l.length > 6 ? html`<button class="link" data-open="soe:all">All ${l.length} emergencies</button>` : ""}` : ""))(declared(cc)), declared(cc).filter(e => !e.declared.ended).length || "")}
    ${part("events", "Events, past 7 days", ev.length ? html`${ev.slice(0, 12).map(eventRow)}${ev.length > 12 ? html`<p class="meta">and ${ev.length - 12} more</p>` : ""}` : "", ev.length || "")}
    ${part("odds", "Betting odds", mk.length ? mk.slice(0, 8).map(market) : "", mk.length || "")}
    ${part(
      "inet",
      "Internet",
      html`${q.map(quietRow)}${
        R.length > 2
          ? html`<p class="meta">
                Internet routes visible to the world, past ${R.length} days: ${R.at(-1).n.toLocaleString()} now.
                ${fell > 0.1 ? html`<strong class="bad">Down ${Math.round(fell * 100)}% from the peak.</strong>` : "Normal."}
              </p>
              ${spark(R, `Internet routes per day, from ${R[0].n} to ${R.at(-1).n}`)}
              <p class="meta">A sudden fall can mean a shutdown ordered by the government.</p>`
          : html`<p class="meta">${rt.busy ? "Loading." : "No route history available."}</p>`
      }`,
      q.some(x => !x.known) ? "quiet spot" : "",
    )}
    ${part(
      "facts",
      "Government and background",
      F
        ? html`<dl>
              ${
                F.state.length
                  ? html`<dt>Head of state</dt>
                      <dd>${F.state.join(", ")}</dd>`
                  : ""
              }${
                F.gov.length
                  ? html`<dt>Head of government</dt>
                      <dd>${F.gov.join(", ")}</dd>`
                  : ""
              }${
                F.form.length
                  ? html`<dt>System</dt>
                      <dd>${F.form.join(", ")}</dd>`
                  : ""
              }${
                F.pop
                  ? html`<dt>Population</dt>
                      <dd>${(F.pop / 1e6).toFixed(F.pop < 1e7 ? 1 : 0)} million</dd>`
                  : ""
              }
            </dl>
            <p class="meta">
              As listed on ${ext("https://www.wikidata.org", "Wikidata")}, which can lag behind events.
            </p>`
        : html`<p class="meta">${f.busy ? "Loading." : "Background can't be loaded right now."}</p>`,
    )}
    ${posts(c.name)}`,
  };
}
