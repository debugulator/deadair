// The lists on the left (or in the sheet on a phone). Each function draws one section.
import { CATS, SEV, SECTIONS, WATCHSETS, OUTLETS } from "../config.js";
import { S, D, T, waiting, dead } from "../core/state.js";
import { html } from "../core/html.js";
import { ago, stamp, plural } from "../core/time.js";
import { ctry, norm } from "../core/geo.js";
import * as an from "../intel/analysis.js";
import { SIGNS } from "../intel/home.js";
import { summary } from "../intel/blueprint.js";
import { divide } from "./map.js";
import { clashes } from "../intel/status.js";
import { warningsFor, allWarned } from "../intel/travel.js";
import { shown } from "./filters.js";
import { graph } from "./graph.js";
import {
  ext,
  seg,
  eventRow,
  riskRow,
  market,
  linkRow,
  bars,
  quietRow,
  empty,
  rated,
  homeRow,
  regionRow,
  planCard,
  storyRow,
  clashRow,
  soeRow,
  declared,
} from "./parts.js";

export const local = { q: "", watchOnly: false }; // things that don't need saving
const go = b =>
  b.cc
    ? "country:" + b.cc
    : b.plant
      ? "plant:" + b.plant
      : b.id?.startsWith("quiet:")
        ? "quiet:" + b.id
        : b.id
          ? "event:" + b.id
          : null;

function overview() {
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

function countries() {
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

function feed() {
  const tab = S.tabs.feed;
  const q = norm(local.q);
  const has = (...t) => !q || norm(t.join(" ")).includes(q);
  const bar = html`<div class="bar">
    ${seg(
      "tabs.feed",
      tab,
      [
        ["breaking", "Breaking"],
        ["news", "All"],
        ["events", "Events"],
        ["odds", "Odds"],
      ],
      "Show",
    )}<input
      type="text"
      id="ff"
      data-local="q"
      value="${local.q}"
      placeholder="Filter this list"
      aria-label="Filter this list"
      autocomplete="off"
    />
  </div>`;
  if (tab === "breaking") {
    const l = D.stories.filter(x => has(x.title, x.place?.name, ...x.outlets, ...x.items.map(i => i.text)));
    const sh = D.shared.filter(x => has(x.title, x.outlet)).slice(0, 8);
    const tr = D.trends.filter(x => has(x.name, x.about)).slice(0, 8);
    return html`${bar}${
      l.length
        ? html`${l.slice(0, 40).map((x, i) => storyRow(x, !i && !q))}
            <p class="meta">
              The past 24 hours, from ${Object.keys(OUTLETS).length} newsrooms and agencies. Software groups their posts
              into stories, leaving out opinion, sport and anything that doesn't look urgent, which is under All.
              Several newsrooms can be repeating the same source, so a high count isn't proof.
            </p>`
        : empty(
            waiting("news")
              ? "Gathering stories."
              : dead("news")
                ? "Headlines can't be reached right now. Trying again shortly."
                : q
                  ? "No matching stories."
                  : "Nothing is breaking right now.",
          )
    }
    ${
      sh.length
        ? html`<h3 class="sub">News people are sharing</h3>
            <p class="meta">Links shared most on Mastodon since yesterday.</p>
            ${sh.map(
              x =>
                html`<article class="news">
                  ${ext(x.url, x.title)}
                  <div class="meta"><span>${x.outlet}, shared by ${plural(x.accounts, "person", "people")}</span></div>
                </article>`,
            )}`
        : ""
    }
    ${
      tr.length
        ? html`<h3 class="sub">Trending on Bluesky</h3>
            <p class="meta">Descriptions are written by Bluesky. Nobody has checked these topics.</p>
            ${tr.map(
              x =>
                html`<article class="news">
                  ${ext(x.url, x.name)}
                  <div class="meta">
                    <span>${x.about}</span><span>${plural(x.posts, "post")} since ${ago(x.since)}</span>
                  </div>
                </article>`,
            )}`
        : ""
    }`;
  }
  if (tab === "events") {
    const l = shown().filter(e =>
      has(e.title, e.place, ctry.get(e.cc)?.name, CATS[e.cat].name, ...(e.items || e.news || []).map(i => i.text)),
    );
    return html`${bar}
      <div class="bar">
        ${seg(
          "sev",
          S.sev,
          [
            [1, "All", SEV[1].color],
            [2, "Serious", SEV[2].color],
            [3, "Severe", SEV[3].color],
          ],
          "How serious",
        )}<button class="link" data-do="layers">Event types</button>
      </div>
      ${
        l.length
          ? html`<p class="meta">${plural(l.length, "event")} on the map</p>
              ${l.slice(0, 200).map(eventRow)}${l.length > 200 ? empty(`Showing the first 200 of ${l.length}. Narrow the filters to see the rest.`) : ""}`
          : empty(
              waiting("usgs", "gdacs", "wiki")
                ? "Loading events."
                : dead("usgs", "gdacs", "wiki")
                  ? "The event feeds can't be reached. Check your connection. This page keeps trying by itself."
                  : "Nothing matches these filters. Try a longer time range or fewer filters.",
            )
      }`;
  }
  if (tab === "odds") {
    const l = D.markets.filter(m => has(m.title, ...m.ccs.map(c => ctry.get(c)?.name)));
    return html`${bar}
      <p class="meta">
        What people on Polymarket are betting will happen, busiest first. The number is the chance the price implies.
        Bettors can be wrong, and small markets are easy to push around.
      </p>
      ${l.length ? l.map(market) : empty(waiting("markets") ? "Loading odds." : dead("markets") ? "Polymarket can't be reached right now. Trying again shortly." : "No matching markets.")}`;
  }
  const l = D.reports.news
    .filter(r => (!S.only || (r.kind && !r.talk)) && has(r.text, r.place?.name))
    .sort((a, b) => b.time - a.time)
    .slice(0, 120);
  const chat = Object.entries(D.chat);
  return html`${bar}<label class="opt"
      ><input type="checkbox" data-set="only" ${S.only ? "checked" : ""} />Emergencies only</label
    >${
      l.length
        ? l.map(
            r =>
              html`<article class="news${r.isNew && Date.now() - r.time < 6e4 ? " fresh" : ""}">
                ${ext(r.url, r.text)}
                <div class="meta">
                  <span>${r.outlet}, ${ago(r.time)}</span
                  >${r.place && r.kind ? html`<button class="pin" data-open="country:${r.place.cc}">${r.place.name}</button>` : ""}
                </div>
              </article>`,
          )
        : empty(
            waiting("news")
              ? "Loading headlines."
              : dead("news")
                ? "Headlines can't be reached right now. Trying again shortly."
                : "No matching headlines.",
          )
    }
    ${
      chat.length
        ? html`<h3 class="sub">What people are posting about</h3>
            <table class="tbl">
              ${chat.map(
                ([t, c]) =>
                  html`<tr>
                    <td>${ext("https://bsky.app/search?q=" + encodeURIComponent(t), t)}</td>
                    <td class="${c.ratio >= 3 ? "bad" : ""}">
                      ${c.rate < 1 ? (c.rate * 60).toFixed(0) + " an hour" : c.rate.toFixed(1) + " a minute"}${c.ratio ? (c.ratio >= 1.5 ? `, ${c.ratio.toFixed(1)} times usual` : ", about usual") : ""}
                    </td>
                  </tr>`,
              )}
            </table>`
        : ""
    }`;
}

/** One line on what a provider says about itself. */
const own = (id, name) => {
  const o = D.official[id];
  if (!o) return "";
  if (!o.readable)
    return o.failed
      ? "Their status page can't be reached right now"
      : "Their status page can't be read from a web page";
  const n = Object.keys(o.regions).length;
  return n ? `They list open problems in ${plural(n, "region")}` : "They report no problems";
};
function network() {
  const tab = S.tabs.network;
  const bar = html`<div class="bar">
    ${seg(
      "tabs.network",
      tab,
      [
        ["quiet", "Quiet spots"],
        ["services", "Services and checks"],
      ],
      "Show",
    )}
  </div>`;
  const odd = clashes(D, cc => ctry.get(cc)?.name || cc);
  const fresh = odd.filter(c => !c.old);
  const old = odd.filter(c => c.old);
  const mismatch = odd.length
    ? html`<h3 class="sub">Status pages that don't match</h3>
        <p class="meta">Where a provider's own status page disagrees with what we can measure.</p>
        ${fresh.map(clashRow)}${
          old.length
            ? html`<details class="plain">
                <summary>${plural(old.length, "long-running mismatch", "long-running mismatches")}</summary>
                ${old.map(clashRow)}
              </details>`
            : ""
        }`
    : "";
  if (tab === "quiet")
    return html`${bar}${fresh.length ? mismatch : ""}${fresh.length ? html`<h3 class="sub">Quiet spots</h3>` : ""}
      <p class="meta">
        Places where the internet suddenly dropped. Most turn out to be ordinary faults. A few are the first sign of
        something bigger.
      </p>
      ${D.offline ? empty("Your own connection looks unreliable, so cloud checks are paused.") : ""}${D.quiet.length ? D.quiet.map(quietRow) : empty(waiting("ioda", "cloudflare", "clouds") ? "Listening." : dead("ioda", "cloudflare") ? "The outage feeds can't be reached, so quiet spots can't be detected right now." : "No unusual silence anywhere right now.")}`;
  const by = {};
  D.regions.forEach(r => (by[r.net] ??= []).push(r));
  const cf = D.pops;
  const up = cf.filter(p => p.state !== "down").length;
  const lvl = { minor: "bad", major: "bad", critical: "bad", unknown: "off" };
  const sp = D.space;
  const m = sp && Math.max(sp.radio, sp.radiation, sp.geomagnetic);
  return html`${bar}
    <h3 class="sub">Check any site</h3>
    <p class="meta">Tries it from 30 countries and shows the answers on the map.</p>
    <form class="check" id="check">
      <input
        type="text"
        id="host"
        value="${local.host || ""}"
        data-local="host"
        placeholder="example.com"
        aria-label="Web address to check"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        maxlength="253"
      /><button class="btn solid" ${D.checking ? "disabled" : ""}>${D.checking ? "Checking" : "Check"}</button>
    </form>
    <div aria-live="polite">${D.checkMsg ? html`<p class="meta">${D.checkMsg}</p>` : ""}</div>
    ${D.check ? html`<button class="link" data-do="clearcheck">Clear from map</button>` : ""} ${mismatch}
    <h3 class="sub">Global networks</h3>
    <table class="tbl">
      ${
        cf.length
          ? html`<tr>
              <td>Cloudflare</td>
              <td>${up} of ${cf.length} locations online</td>
            </tr>`
          : ""
      }${Object.entries(by).map(([n, r]) => {
        const ok = r.filter(x => x.state !== "down" && x.state !== "unknown").length;
        return html`<tr>
          <td>${n}<small>${own(r[0].provider, n)}</small></td>
          <td class="${ok < r.length ? "bad" : ""}">${ok} of ${r.length} regions answering you</td>
        </tr>`;
      })}${
        !cf.length && !D.regions.length
          ? html`<tr>
              <td>Checking networks.</td>
              <td></td>
            </tr>`
          : ""
      }
    </table>
    <h3 class="sub">Internet services</h3>
    <table class="tbl">
      ${
        D.services.length
          ? D.services.map(
              s =>
                html`<tr>
                  <td>
                    ${ext(s.url, s.name)}${(s.open || []).map(i => html`<small>${ext(i.url, i.text)}, since ${ago(i.since)}</small>`)}${s.planned ? html`<small>${plural(s.planned, "planned maintenance job")} under way</small>` : ""}
                  </td>
                  <td class="${lvl[s.level] ?? ""}">${s.words}</td>
                </tr>`,
            )
          : html`<tr>
              <td>Loading.</td>
              <td></td>
            </tr>`
      }
    </table>
    ${
      D.infocon
        ? html`<h3 class="sub">Internet attack level</h3>
            <p class="meta">
              ${{ green: "Green. Nothing unusual.", yellow: "Yellow. A significant new threat is being tracked.", orange: "Orange. A major disruption is close or under way.", red: "Red. Parts of the internet are failing." }[D.infocon]}
              From the ${ext("https://isc.sans.edu", "SANS Internet Storm Center")}.
            </p>`
        : ""
    }
    ${
      sp
        ? html`<h3 class="sub">Space weather</h3>
            <p class="meta">
              ${m ? `Active: radio blackout R${sp.radio}, radiation storm S${sp.radiation}, geomagnetic storm G${sp.geomagnetic}. Scales run from 0 to 5.` : "Quiet. No solar storms affecting radio, satellites or power grids."}
            </p>`
        : ""
    }`;
}

function links() {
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

function cases() {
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

export const SECTION = { overview, countries, feed, network, links, cases };
export const title = () => SECTIONS[S.section].name;
