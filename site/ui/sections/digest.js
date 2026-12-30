// The Digest: the past 24 hours on one page, as top stories, by location, by what changed, or near one place. It covers the map, and is redrawn from live data like every other section.
import { S, D, HEALTH, waiting, dead } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural, updown } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { LEVELS, because, pct, end, perDay } from "../../intel/analysis.js";
import * as dg from "../../intel/digest.js";
import { seg, empty, bars } from "../parts.js";
import { openParts } from "../pages/shared.js";
import { slopes, scale } from "../digest-charts.js";
import { near, called } from "./near.js";
import { local } from "./shared.js";

const list = a => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const COUNT = "No One Two Three Four Five Six Seven Eight Nine".split(" ");
const count = (n, one, many = one + "s") => `${COUNT[n] || n} ${n === 1 ? one : many}`;
const id = name => "d-" + name.toLowerCase().replace(/\W+/g, "-");
const link = (ref, text) => html`<button class="dl" data-open="${ref}">${text}</button>`;
const quietRef = q => "quiet:" + q.id;
const cause = e => {
  const [, why] = e.title.split(/: (.*)/s);
  return why ? `, for ${why}` : "";
};
const where = e => e.place.replace(/, (United States|Canada)$/, "");
const rated = r => html`<b style="color:${r.level.color}">${r.score}, ${r.level.name.toLowerCase()}</b>`;
const moved = n => (n ? updown(n) : "no change");
/** The level's colour, or plain grey for low ratings, whose own colour is too dark to read. */
const tint = r => (r.level.sev ? r.level.color : "var(--soft)");
const newsrooms = s => (s.outlets.length === 1 ? `Only ${s.outlets[0]} so far` : `${s.outlets.length} newsrooms`);
const oddsLine = m =>
  `Betting odds: “${m.title}” is ${updown(Math.round(m.day * 100))} points in a day, to ${pct(m.p)}.`;
const warnLine = w => `${w.by} on ${ctry.get(w.cc)?.name}: ${end(w.words)}`;

const most = () => Math.max(1, ...D.stories.map(s => s.outlets.length));
/** One story: headline, how many newsrooms have it next to the most covered story, and the rating of where it is. */
function story(s, lead) {
  const r = D.ratings.find(x => x.cc === s.place?.cc && x.level.sev);
  const more = lead ? dg.angles(s) : [];
  const w = lead ? dg.warned(D, Date.now()).filter(x => x.cc === s.place?.cc) : [];
  const m = lead && dg.swing(D.markets.filter(x => x.ccs?.includes(s.place?.cc)));
  return html`<article class="${lead ? "lead" : ""}">
    <h4>${link("story:" + s.id, s.title)}</h4>
    <p class="reach">
      <span class="meter"><i style="width:${Math.max(2, (s.outlets.length / most()) * 100)}%"></i></span>
      ${newsrooms(s)}
    </p>
    ${
      more.length || w.length || m
        ? html`<ul>
            ${more.map(i => html`<li>${end(i.text)} <small>${i.outlet}</small></li>`)}${w.map(x => html`<li>${warnLine(x)}</li>`)}${m ? html`<li>${oddsLine(m)}</li>` : ""}
          </ul>`
        : ""
    }
    ${r ? html`<p class="soft">${r.name} is rated ${rated(r)}, ${moved(r.change)} in a day.</p>` : ""}
  </article>`;
}
const block = (title, body) =>
  html`<section>
    <h3>${title}</h3>
    ${body}
  </section>`;
const riskLines = l =>
  html`<ul class="nums">
    ${l.map(r => html`<li>${link("country:" + r.cc, r.name)}<b style="color:${tint(r)}">${r.score}</b><span>${moved(r.change)}</span></li>`)}
  </ul>`;

/** Whether outage detection is failing, so finding nothing means nothing. */
const blind = () => dead("ioda");
/** Is the internet up? One sentence, then the numbers behind it. */
function network(net) {
  const { cdn, nets, services, quiet } = net;
  const wait = !cdn.all && !nets.length;
  if (wait)
    return html`<p>
      ${waiting("cloudflare", "clouds") ? "Checking." : "The network feeds can't be reached right now."}
    </p>`;
  const rows = [
    cdn.all && [
      "Cloudflare locations",
      `${cdn.up} of ${cdn.all} online${cdn.fresh ? `, ${cdn.fresh} lost today` : ""}`,
      cdn.fresh > 0,
    ],
    ...nets.map(n => [`${n.name} regions`, `${n.up} of ${n.all} answering you`, n.up < n.all]),
    services.all && [
      "Internet services",
      services.bad.length ? `${services.bad.length} of ${services.all} report problems` : `all ${services.all} working`,
      services.bad.length > 0,
    ],
  ].filter(Boolean);
  const bad = services.bad.map(s => s.name);
  return html`<p>
      ${quiet.length ? html`<b>${count(quiet.length, "place has", "places have")} gone quiet online</b>: ${quietNames(quiet, 6)}.` : blind() ? "" : html`<b>No place has gone quiet online.</b>`}
      ${blind() ? "The outage detector can’t be reached right now, so drops may be missing here." : ""}
      ${bad.length ? `${list(bad)} ${bad.length === 1 ? "reports" : "report"} problems.` : ""}
    </p>
    <dl>
      ${rows.map(
        ([k, v, off]) =>
          html`<div>
            <dt>${k}</dt>
            <dd class="${off ? "off" : ""}">${v}</dd>
          </div>`,
      )}
    </dl>
    <button class="link" data-goto="network:services">Full network status</button>`;
}
/** Names of quiet places, each one a link. */
function quietNames(l, max) {
  const more = l.length - max;
  const shown = l.slice(0, max).map(q => link(quietRef(q), q.name.replace(/, (.+)$/, " ($1)")));
  return shown.map(
    (x, i) =>
      html`${i ? (i === shown.length - 1 && more <= 0 ? " and " : ", ") : ""}${x}${i === shown.length - 1 && more > 0 ? ` and ${more} more` : ""}`,
  );
}
/** The same for one part of the world, as a single line. */
function wiresLine({ quiet, cdn, clouds, old }) {
  const bits = [
    cdn.all && `${cdn.up} of ${cdn.all} Cloudflare locations online${cdn.fresh ? ` (${cdn.fresh} lost today)` : ""}`,
    clouds.all &&
      `${clouds.up} of ${clouds.all} cloud regions answering${old ? ` (${plural(old, "long-running outage")})` : ""}`,
  ].filter(Boolean);
  if (!bits.length && !quiet.length) return "";
  return html`<p class="wires">
    <b>Internet:</b>
    ${quiet.length ? html`${quietNames(quiet, 4)} went quiet. ` : bits.length && !blind() ? "Nowhere has gone quiet. " : ""}${bits.length ? end(list(bits).replace(/^./, c => c.toUpperCase())) : ""}
  </p>`;
}

function top(now) {
  const l = dg.covered(D);
  const shown = new Set(l.flatMap(s => s.items.map(i => i.text)));
  const odd = dg.overlooked(D, now).filter(x => !shown.has(x.text));
  const severe = D.ratings.filter(r => r.level.sev === 3);
  const best = severe.length ? severe.slice(0, 6) : D.ratings.slice(0, 5);
  const serious = D.ratings.filter(r => r.level.sev === 2 && !best.includes(r)).length;
  const rising = dg
    .movers(D)
    .filter(r => r.change > 0)
    .slice(0, 4);
  const soe = dg.emergencies(D, now);
  const quake = dg.strongest(D, now);
  const at = l[0]?.place && ctry.get(l[0].place.cc)?.name;
  const intro = [
    l[0]?.outlets.length > 1 &&
      `${at ? `News about ${at}` : "One story"} is the most covered, in ${l[0].outlets.length} newsrooms.`,
    severe.length && `${count(severe.length, "country is", "countries are")} rated severe.`,
    rising[0] && `${rising[0].name}’s risk rose most, by ${rising[0].change} points in a day.`,
  ].filter(Boolean);
  return html`<p class="intro">${intro.join(" ")}</p>
    <div class="cols">
      <div class="main">
        <h3 class="soft">Most covered</h3>
        ${l.length ? l.map((s, i) => story(s, !i)) : empty(waiting("news") ? "Gathering stories." : "No big stories in the past day.")}
        ${
          odd.length
            ? html`<section class="box">
                <h3>Deadly, but barely covered</h3>
                <p class="soft">Ten or more deaths reported in the past day, by three of our sources or fewer.</p>
                <ul class="toll">
                  ${odd.slice(0, 4).map(x => html`<li><b>${x.deaths.toLocaleString("en")}</b>${link("event:" + x.e.id, x.text)}</li>`)}
                </ul>
              </section>`
            : ""
        }
      </div>
      <div class="side">
        ${block("Highest risk", html`${riskLines(best)}${serious ? html`<button class="link" data-goto="countries:risk">${plural(serious, "more country", "more countries")} rated serious</button>` : ""}`)}
        ${
          rising.length
            ? block(
                "Rising",
                rising.map(
                  r =>
                    html`<p>${link("country:" + r.cc, `${r.name}, up ${r.change} to ${r.score}`)}. ${because(r)}</p>`,
                ),
              )
            : ""
        }
        ${
          soe.held || soe.over.length
            ? block(
                "Emergencies in the US and Canada",
                html`${soe.fresh.map(e => html`<p><b>New:</b> ${link("event:" + e.id, where(e))}${cause(e)}.</p>`)}${soe.over.map(e => html`<p><b>Lifted:</b> ${link("event:" + e.id, where(e))}${cause(e)}.</p>`)}<button
                    class="link"
                    data-open="soe:all"
                  >
                    ${soe.held} in force
                  </button>`,
              )
            : ""
        }
        ${block("The internet", network(dg.internet(D)))}
        ${quake ? block("Strongest earthquake", html`<p>${link("event:" + quake.id, `Magnitude ${quake.mag.toFixed(1)}`)}, ${quake.place}.</p>`) : ""}
      </div>
    </div>`;
}

function part(p) {
  const known = p.rated.filter(r => r.level.sev);
  const l = known.length ? known : p.rated.slice(0, 3);
  const told = new Set(p.stories.flatMap(s => s.items.map(i => i.text)));
  const notes = [
    ...p.deadly.filter(x => !told.has(x.text)).map(x => link("event:" + x.e.id, end(x.text))),
    ...p.fresh.map(e => html`New state of emergency in ${link("event:" + e.id, where(e))}${cause(e)}.`),
    ...p.over.map(e => html`State of emergency lifted in ${link("event:" + e.id, where(e))}.`),
    ...p.warned.map(w => link("country:" + w.cc, warnLine(w))),
    p.quake &&
      html`${link("event:" + p.quake.id, `Magnitude ${p.quake.mag.toFixed(1)} earthquake`)}, ${p.quake.place}.`,
    p.odds && oddsLine(p.odds),
  ].filter(Boolean);
  const key = id(p.name);
  return html`<section class="part">
    <div class="where">
      <h3 id="${key}" tabindex="-1">${p.name}</h3>
      ${
        l.length
          ? html`${scale(l)}${riskLines(l.slice(0, 3))}${
              l.length > 3
                ? html`<details class="plain" data-part="${key}" ${openParts.has(key) ? "open" : ""}>
                    <summary>${l.length - 3} more</summary>
                    ${riskLines(l.slice(3))}
                  </details>`
                : ""
            }`
          : html`<p class="soft">Nothing rated here.</p>`
      }
    </div>
    <div class="what">
      ${p.stories.map(
        (s, i) =>
          html`<article class="${i ? "" : "lead"}">
            <h4>${link("story:" + s.id, s.title)}</h4>
            <p class="soft">${newsrooms(s)}</p>
          </article>`,
      )}${
        notes.length
          ? html`<ul>
              ${notes.map(n => html`<li>${n}</li>`)}
            </ul>`
          : p.stories.length
            ? ""
            : html`<p>No major events to report.</p>`
      }${wiresLine(p.net)}
    </div>
  </section>`;
}
function places(now) {
  const { parts, elsewhere } = dg.places(D, now);
  const high = D.ratings[0];
  const wide = dg.covered(D, 20).find(s => dg.partOf(s.place?.cc));
  const say = [
    high && `The highest risk is in ${high.name}.`,
    wide?.outlets.length > 1 &&
      `The most covered news is about ${ctry.get(wide.place.cc).name}, in ${wide.outlets.length} newsrooms.`,
  ].filter(Boolean);
  return html`<p class="intro">${say.join(" ")}</p>
    <div class="jump" role="group" aria-label="Jump to a region">
      ${parts.map(p => html`<button data-do="jump" data-val="${id(p.name)}">${p.name}${p.rated[0] ? html` <b style="color:${tint(p.rated[0])}">${p.rated[0].score}</b>` : ""}</button>`)}
    </div>
    <section class="box net">
      <h3>The internet, worldwide</h3>
      ${network(dg.internet(D))}
    </section>
    ${parts.map(part)}
    ${
      elsewhere.length
        ? html`<section class="part">
            <div class="where"><h3>No single place</h3></div>
            <div class="what">
              ${elsewhere.map(
                s =>
                  html`<article>
                    <h4>${link("story:" + s.id, s.title)}</h4>
                    <p class="soft">${newsrooms(s)}</p>
                  </article>`,
              )}
            </div>
          </section>`
        : ""
    }
    <p class="note">
      On each scale, 0 is on the left and 100 on the right.
      ${list([...LEVELS].reverse().map((l, i) => (i ? `${l.name.toLowerCase()} at ${l.min}` : `${l.name} starts at ${l.min}`)))}.
      The number beside each region is its highest rated country.
    </p>`;
}

function changes(now) {
  const days = perDay(D.reports.wiki);
  const wd = t => new Date(t).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
  const m = dg.movers(D).slice(0, 8);
  const f = dg.flow(D, now);
  const still = D.ratings.filter(r => r.level.sev === 3 && !m.includes(r)).slice(0, 5);
  const row = (ref, title, small) => html`<li>${link(ref, title)}<small>${small}</small></li>`;
  const fresh = [
    ...f.fresh.soe.map(e => row("event:" + e.id, e.title, `Declared about ${ago(e.declared.since)}`)),
    ...f.fresh.quiet.map(q => row(quietRef(q), `${q.name} went quiet online`, ago(q.since))),
    ...f.fresh.warned.map(w =>
      row("country:" + w.cc, `Travel warning for ${ctry.get(w.cc)?.name}`, warnLine(w).split(": ").slice(1).join(": ")),
    ),
    ...f.fresh.stories.map(s => row("story:" + s.id, s.title, `${newsrooms(s)}, first seen ${ago(s.first)}`)),
  ];
  const col = (t, l) =>
    l.length
      ? html`<section>
          <h3>${t}</h3>
          <ul class="rows">
            ${l}
          </ul>
        </section>`
      : "";
  return html`${
      m.length
        ? html`<div class="cols even">
            <section>
              <h3>Risk ratings that moved</h3>
              ${slopes([...m, ...still])}
            </section>
            <section>
              <h3>Why they moved</h3>
              ${m.map(r => html`<p>${link("country:" + r.cc, r.name)}, <b class="${r.change > 0 ? "up" : "down"}">${updown(r.change)}</b><br />${because(r)}</p>`)}
              <p class="box">A falling number often means the news is older, not that a place is safer.</p>
            </section>
          </div>`
        : html`<p class="intro">No country’s rating has moved by ${dg.MOVED} points or more since yesterday.</p>`
    }
    <div class="cols three">
      ${col("New", fresh)}${col(
        "Still going",
        f.going.map(s => row("story:" + s.id, s.title, `${newsrooms(s)}, latest ${ago(s.last)}`)),
      )}${col(
        "Over",
        f.over.map(e => row("event:" + e.id, `State of emergency in ${where(e)}`, `Lifted ${ago(e.declared.ended)}`)),
      )}
    </div>
    <section class="daily">
      <h3>Conflict reports per day</h3>
      <p class="meta">From Wikipedia's daily log. Today isn't over yet.</p>
      ${bars(
        days.map((d, i) => ({
          n: d.conflict,
          name: i === 6 ? "Today" : wd(d.day),
          long: i === 6 ? "Today so far" : wd(d.day),
        })),
        "Conflict reports per day",
      )}
    </section>
    <p class="note">
      Changes leave out live headlines and official weather warnings, because yesterday’s can’t be looked up to
      compare.${still.length ? " Thin lines are countries rated severe that barely moved." : ""} Stories are new for 12
      hours.
    </p>`;
}

const VIEW = { near, top, places, changes };
export function digest() {
  const now = Date.now();
  const all = Object.values(HEALTH);
  const good = all.filter(h => h.state === "good").length;
  const wait = !all.length || all.some(h => h.state === "wait"); // at first, no feed has been set up yet
  const t = new Date(now);
  const day = t.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const time = t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const tab = S.tabs.digest;
  const mine = tab === "near";
  const placed = mine && S.place && !local.placing;
  return html`<div class="digest">
    <header>
      <h2>${placed ? `Near ${called(S.place)}` : mine ? "What’s near you?" : day}</h2>
      ${placed ? html`<button class="link" data-do="placing">Change place</button>` : ""}
      <p class="soft">
        ${mine ? `${day}, ${time}.` : `The past 24 hours, as of ${time}.`}
        ${all.length ? `${good} of ${all.length} feeds ${wait ? "so far, so numbers may still shift" : "answered"}.` : ""}
      </p>
      <div class="bar">
        ${seg(
          "tabs.digest",
          tab,
          [
            ["near", "Near you"],
            ["top", "Top stories"],
            ["places", "By location"],
            ["changes", "What changed"],
          ],
          "Show the day as",
        )}${mine ? "" : html`<button class="btn" data-do="share">Copy link</button>`}
      </div>
    </header>
    ${mine || D.ratings.length || D.stories.length ? VIEW[tab](now) : empty(wait ? "Reading the feeds." : "The feeds can't be reached right now. This page keeps trying by itself.")}
  </div>`;
}
