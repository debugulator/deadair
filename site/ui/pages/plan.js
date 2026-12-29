// Project 2025: progress by goal and agency.
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { plural } from "../../core/time.js";
import { pressure } from "../../intel/home.js";
import { summary, lasting, MATCH } from "../../intel/blueprint.js";
import { ext, spark, stack } from "../parts.js";
import { openParts, part, date, month } from "./shared.js";

export function planPage() {
  const p = summary(D.blueprint);
  if (!p) return null;
  const all = D.blueprint.goals;
  const LEFT = ["Not started", "Under way", "Carried out"];
  const goal = g =>
    html`<li>
      ${ext("https://www.project2025.observer/en/objective/" + encodeURIComponent(g[0]), g[2])}<small
        >${LEFT[g[3]]}${g[4] ? " " + date(g[4]) : ""}${g[6] ? ". Court orders involved" : ""}</small
      >
    </li>`;
  const table = l =>
    html`<table class="tbl plan">
      ${l.map(
        x =>
          html`<tr>
            <td>${x.name}${stack(x, x.name)}</td>
            <td>${x.done} of ${x.all}</td>
          </tr>`,
      )}
    </table>`;
  return {
    title: "Project 2025",
    at: null,
    color: "#8fc3e8",
    country: "US",
    save: { place: `${p.done} of ${p.all} goals carried out` },
    sub: `${Math.round(p.share * 100)}% by the tracker's own measure, which counts goals under way as half`,
    body: html`${stack(p, "All goals")}
      <div class="keys">
        <span class="k-a"><i></i>${p.done} carried out</span><span class="k-b"><i></i>${p.going} under way</span
        ><span class="k-c"><i></i>${p.all - p.done - p.going} not started</span>
      </div>
      <p>
        A 2023 policy plan from the Heritage Foundation, a conservative think tank, and allied groups. This counts how
        many of its goals the US government has acted on.
      </p>
      <p class="meta">
        ${plural(p.lately, "goal")} carried out in the 90 days before the last
        update${p.court ? `, and ${p.court} ${p.court === 1 ? "involves" : "involve"} court orders` : ""}.${p.stale ? " The tracker hasn't changed in two months." : ""}
      </p>
      ${
        p.months.length > 3
          ? html`<h3>Goals carried out over time</h3>
              ${spark(p.months, `Goals carried out, from ${p.months[0].n} to ${p.months.at(-1).n}`)}
              <p class="meta ends">
                <span>${p.months[0].n} by the end of ${month(p.months[0].t)}</span
                ><span>${p.months.at(-1).n} by ${month(p.months.at(-1).t)}</span>
              </p>`
          : ""
      }
      ${part(
        "counts",
        "What counts towards the US rating",
        html`<p>
            These goals fit the five warning signs used for every country: silencing the press, or removing checks on
            the leader. On their own they add
            ${pressure([], [], Date.now(), 14, false, lasting(D.blueprint))[0]?.points || 0} of the 20 points for
            government pressure at home.
          </p>
          <ul class="reports">
            ${all.filter(g => g[3] && MATCH[g[0].slice(0, 8)]).map(g => html`${goal(g)}`)}
          </ul>
          <p class="meta">
            Chosen by hand with one test: would this count if any other government did it? Other goals are left out as
            ordinary policy, however disputed, including taxes, energy, schools, abortion, border rules and budget cuts.
            You may draw that line differently.
          </p>`,
        all.filter(g => g[3] && MATCH[g[0].slice(0, 8)]).length,
      )}${part("agencies", "By agency", table(p.agencies), p.agencies.length)}${part("subjects", "By subject", table(p.subjects.slice(0, 15)), "top 15")}${part(
        "latest",
        "Latest carried out",
        html`<ul class="reports">
          ${p.latest.map(goal)}
        </ul>`,
      )}
      ${part(
        "goals",
        "Every goal",
        openParts.has("goals")
          ? p.agencies.map(
              a =>
                html`<h3>${a.name}</h3>
                  <ul class="reports">
                    ${all
                      .filter(g => g[1] === a.name)
                      .sort((x, y) => y[3] - x[3])
                      .map(goal)}
                  </ul>`,
            )
          : " ",
        p.all,
      )}
      ${
        p.second
          ? part(
              "second",
              "A second count",
              html`<p>
                  The Center for Progressive Reform and Governing for Impact say
                  ${(p.second.stated || [p.second.acted])[0]} of ${(p.second.stated || [0, p.second.all])[1]} proposals
                  had been proposed, attempted or completed by ${month(Date.parse(p.second.updated + "-01T00:00Z"))}.
                </p>
                <p class="meta">
                  The table counts every entry in their list that has any action
                  noted${p.second.stated && p.second.stated[0] !== p.second.acted ? `, which comes to ${p.second.acted}. They don't explain the difference` : ""}.
                </p>
                <table class="tbl plan">
                  ${p.second.agencies.map(
                    ([n, all, done, tried, put]) =>
                      html`<tr>
                        <td>${n}${stack({ all, done, going: tried + put }, n)}</td>
                        <td>${done + tried + put} of ${all}</td>
                      </tr>`,
                  )}
                </table>`,
            )
          : ""
      }
      <p class="meta">
        Sources: ${ext("https://www.project2025.observer/en", "Project 2025 Tracker")}, run by volunteers, and the
        ${ext("https://progressivereform.org/tracking-trump-2/project-2025-executive-action-tracker/", "Center for Progressive Reform")},
        which opposes the plan. Each decides for itself what counts as carried out, and they count different things, so
        the totals don't match. An action matching a goal doesn't prove the plan caused it.
      </p>
      <p class="meta">
        These goals are federal, so they count for the country and not for single states. States are rated on warning
        signs reported there, such as troops sent to a city.
      </p>`,
  };
}
