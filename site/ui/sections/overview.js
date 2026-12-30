// The World Map section: the lists shown beside the map.
import { SEV, WATCHSETS } from "../../config.js";
import { S, D, T, waiting, dead } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import * as an from "../../intel/analysis.js";
import { summary } from "../../intel/blueprint.js";
import { warningsFor, allWarned } from "../../intel/travel.js";
import { ext, riskRow, bars, empty, rated, homeRow, planCard, storyRow, soeRow, declared } from "../parts.js";
import { go } from "./shared.js";

export function overview() {
  if (!D.brief.length && waiting("usgs", "gdacs", "wiki", "wars")) return empty("Reading the feeds.");
  const watch = S.watch
    .map(cc => rated(cc) || { cc, name: ctry.get(cc)?.name || cc, score: 0, change: 0, level: an.level(0) })
    .sort((a, b) => b.score - a.score);
  const top = D.ratings.filter(r => r.level.sev && !S.watch.includes(r.cc)).slice(0, watch.length ? 5 : 8);
  const warned = allWarned(D)
    .flatMap(cc =>
      warningsFor(cc, D)
        .filter(w => w.pts && Date.now() - w.changed < 4 * 864e5)
        .map(w => ({ ...w, cc })),
    )
    .sort((a, b) => b.changed - a.changed)
    .slice(0, 5);
  const days = an.perDay(D.reports.wiki);
  const wd = t => new Date(t).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
  const pz = D.pizza;
  const busy = D.chokes.filter(c => c.sev);
  return html`${
      !T.at && D.stories.length
        ? html`<h3 class="sub">Breaking</h3>
            ${D.stories.slice(0, 3).map(x => storyRow(x))}<button class="link" data-goto="feed:breaking">
              All breaking stories
            </button>`
        : ""
    }
    <h3 class="sub">${T.at ? "At that moment" : "Right now"}</h3>
    <ul class="points">
      ${D.brief.length ? D.brief.map(b => html`<li><button ${b.go.tab ? html`data-goto="feed:odds"` : html`data-open="${go(b.go)}"`}>${b.text}</button></li>`) : html`<li class="empty">Nothing stands out in the feeds.</li>`}
    </ul>
    <h3 class="sub">Your watchlist</h3>
    ${
      watch.length
        ? html`${watch.map(riskRow)}<button class="link" data-do="unwatch-all">Clear watchlist</button>`
        : html`<p class="meta">
              Pick the governments you want to keep an eye on. They stay at the top here, and alerts cover them. You can
              also open any country and press Watch.
            </p>
            <div class="sets">
              ${WATCHSETS.map(
                (w, i) =>
                  html`<div>
                    <button class="btn" data-do="watchset" data-val="${i}">${w.name}</button>
                    <p class="meta">${w.cc.map(c => ctry.get(c)?.name).join(", ")}. ${ext(w.url, w.source)}</p>
                  </div>`,
              )}
              <div>
                <button class="btn" data-do="watchset" data-val="top">The five highest rated today</button>
                <p class="meta">
                  ${D.ratings
                    .slice(0, 5)
                    .map(r => r.name)
                    .join(", ")}
                </p>
              </div>
            </div>`
    }
    <h3 class="sub">${watch.length ? "Highest risk elsewhere" : "Highest risk"}</h3>
    ${top.map(riskRow)}<button class="link" data-goto="countries:risk">All rated countries</button
    ><button class="link" data-do="how">How ratings work</button>
    ${(l =>
      l.length
        ? html`<h3 class="sub">States of emergency</h3>
            <p class="meta">In force in the US and Canada.</p>
            ${l.slice(0, 5).map(soeRow)}<button class="link" data-open="soe:all">All ${l.length} emergencies</button>`
        : "")(declared().filter(e => !e.declared.ended))}
    ${
      D.home.length
        ? html`<h3 class="sub">Governments and their own people</h3>
            <p class="meta">Warning signs reported at home in the past 14 days.</p>
            ${D.home.slice(0, 4).map(homeRow)}<button class="link" data-goto="countries:home">All countries</button>`
        : ""
    }
    ${planCard(summary(D.blueprint))}
    ${
      warned.length
        ? html`<h3 class="sub">Changed travel warnings</h3>
            ${warned.map(a => html`<button class="item" data-open="country:${a.cc}"><strong>${ctry.get(a.cc)?.name}</strong><span>${a.note || a.words}</span><small>${a.by}, ${ago(a.changed)}</small></button>`)}`
        : ""
    }
    ${
      D.near.length
        ? html`<h3 class="sub">Nuclear plants near danger</h3>
            ${D.near.slice(0, 5).map(n => html`<button class="item" data-open="plant:${n.plant.id}"><strong>${n.plant.name}, ${ctry.get(n.plant.cc)?.name}</strong><span>${n.hits[0] ? `${n.hits[0].e.title}, ${n.hits[0].d} km away` : "The internet nearby has gone quiet"}</span></button>`)}`
        : ""
    }
    <h3 class="sub">Shipping chokepoints</h3>
    ${D.chokes.slice(0, Math.max(4, busy.length)).map(c => html`<button class="state" data-open="choke:${c.name}" style="--c:${c.sev ? SEV[c.sev].color : "#5fd0a0"}"><i class="dot"></i><span>${c.name}</span><small>${c.reports ? plural(c.reports, "conflict event") + " nearby" : c.odds.length ? `${an.pct(c.odds[0].p)} odds of trouble` : "Calm"}</small></button>`)}
    ${
      D.rising.length
        ? html`<h3 class="sub">What people are suddenly reading</h3>
            <p class="meta">Wikipedia pages read far more than a week ago.</p>
            <table class="tbl">
              ${D.rising.slice(0, 5).map(
                t =>
                  html`<tr>
                    <td>
                      ${ext("https://en.wikipedia.org/wiki/" + encodeURIComponent(t.title.replace(/ /g, "_")), t.title)}
                    </td>
                    <td>${t.times ? Math.round(t.times) + " times usual" : "new in the top 1,000"}</td>
                  </tr>`,
              )}
            </table>`
        : ""
    }
    <h3 class="sub">Conflict reports per day</h3>
    <p class="meta">From Wikipedia's daily log. Today isn't over yet.</p>
    ${bars(
      days.map((d, i) => ({
        n: d.conflict,
        name: i === 6 ? "Today" : wd(d.day),
        long: i === 6 ? "Today so far" : wd(d.day),
      })),
      "Conflict reports per day",
    )}
    <h3 class="sub">Pentagon Pizza Index</h3>
    ${
      pz
        ? html`<p class="pz">
              <strong>${["Ovens cold", "Warming up", "Extra large"][pz.level]}</strong>
              ${pz.today ? plural(pz.today, "post") : "No posts"} in 24 hours. A normal day has about
              ${pz.usual < 1.5 ? "one" : Math.round(pz.usual)}.
            </p>
            ${bars(
              pz.perDay.map((n, i) => ({
                n,
                name: i === 13 ? "Now" : i === 0 ? "13d ago" : "",
                long: i === 13 ? "Last 24 hours" : `${13 - i} days ago`,
              })),
              "Posts about Pentagon pizza per day",
            )}
            <p class="meta">
              Legend says pizza orders near the Pentagon jump before a crisis. The sites that tracked the shops have
              shut down, so this counts Bluesky posts about it. It follows the news as much as it predicts it, and it
              doesn't affect any rating.
            </p>`
        : html`<p class="meta">
            ${dead("pizza") ? "Pizza intelligence can't be reached right now." : "Counting pizzas."}
          </p>`
    }`;
}
