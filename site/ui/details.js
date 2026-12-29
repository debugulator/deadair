// The details panel: everything known about one country, event, place or link.
import { CATS, SEV, STATES } from "../config.js";
import { S, D, emit } from "../core/state.js";
import { html, render } from "../core/html.js";
import { ago, when, plural } from "../core/time.js";
import { ctry, km } from "../core/geo.js";
import * as an from "../intel/analysis.js";
import { SIGNS, pressure } from "../intel/home.js";
import * as rel from "../intel/relations.js";
import * as src from "../feeds/sources.js";
import { regionCodes, regionSignal } from "../feeds/network.js";
import { loadRegional } from "../feeds/local.js";
import { fema } from "../feeds/emergencies.js";
import { areas, area, areaAt, areasIn } from "../core/areas.js";
import { placed, wired, adviceNaming, span } from "../intel/regional.js";
import { summary, lasting, MATCH } from "../intel/blueprint.js";
import { standing } from "../intel/stories.js";
import { compare } from "../intel/status.js";
import { warningsFor } from "../intel/travel.js";
import { setFocus, fly, frame, paintMap } from "./map.js";
import {
  ext,
  eventRow,
  market,
  linkRow,
  linkText,
  report,
  spark,
  quietRow,
  change,
  incident,
  soeRow,
  declared,
  rated,
  regionRow,
  riskRow,
  stack,
  planCard,
} from "./parts.js";

const $ = s => document.querySelector(s);
const extra = new Map();
const openParts = new Set([
  "latest",
  "who",
  "sharing",
  "soe",
  "fema",
  "newsfor",
  "counts",
  "why",
  "warn",
  "home",
  "events",
  "rnet",
  "regions",
  "over",
  "agencies",
]);
export let ref = null;
/** Fetch something once per item, then redraw. */
function lazy(key, run) {
  const x = extra.get(key);
  if (x && (x.data !== undefined || x.busy || Date.now() - x.at < 60000)) return x;
  const y = { busy: true, at: Date.now() };
  extra.set(key, y);
  if (extra.size > 80) extra.delete(extra.keys().next().value);
  run()
    .then(
      d => {
        y.data = d ?? null;
      },
      () => {
        y.failed = true;
      },
    )
    .finally(() => {
      y.busy = false;
      draw();
    });
  return y;
}
const part = (key, name, body, note = "") =>
  body
    ? html`<details data-part="${key}" ${openParts.has(key) ? "open" : ""}>
        <summary>${name}${note ? html`<small>${note}</small>` : ""}</summary>
        <div>${body}</div>
      </details>`
    : "";
const posts = q =>
  part(
    "posts",
    "What people are posting",
    openParts.has("posts")
      ? (() => {
          const x = lazy("posts:" + q, async () => {
            const by = new Set();
            return (await src.searchPosts(q, 30))
              .filter(p => Date.now() - p.time < 7 * 864e5 && !by.has(p.who) && by.add(p.who))
              .slice(0, 8);
          });
          return html`<p class="meta">Public Bluesky posts matching “${q}”. Nobody has verified these.</p>
            ${
              x.busy
                ? html`<p class="meta">Loading posts.</p>`
                : x.data?.length
                  ? html`<ul class="reports">
                      ${x.data.map(p => html`<li>${ext(p.url, p.text || "Post without text")}<small>${p.who}, ${ago(p.time)}</small></li>`)}
                    </ul>`
                  : html`<p class="meta">
                      ${x.failed ? "Posts can't be loaded right now." : "No recent posts found."}
                    </p>`
            }`;
        })()
      : " ",
  );
const nearNet = o => {
  const drop = D.quiet.filter(q => !q.known && (q.cc === o.cc || km(q, o) < 400));
  const n = [...D.regions, ...D.pops].filter(r => km(o, r) < 500);
  const down = n.filter(r => r.state === "down").length;
  return part(
    "net",
    "Internet nearby",
    html`${drop.length ? drop.map(quietRow) : html`<p class="meta">No unusual drop detected.</p>`}${n.length ? html`<p class="meta">${n.length - down} of ${plural(n.length, "network location")} within 500 km ${n.length - down === 1 ? "is" : "are"} up.</p>` : ""}`,
  );
};

const scores = (r, ref) =>
  html`<div class="parts">
      ${r.parts.map(
        p =>
          html`<div>
            <span>${p.name}</span><b>${p.pts} of ${p.max}</b
            ><span class="meter"><i style="width:${(p.pts / p.max) * 100}%"></i></span
            ><small>${p.why.map(an.end).join(" ")}</small>
          </div>`,
      )}
    </div>
    <button class="link" data-do="how" data-val="${ref}">See how this adds up</button>`;
const date = d =>
  new Date(d + "T12:00Z").toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const month = t => new Date(t).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });

const KINDS = {
  country(cc) {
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
    const f = lazy("facts:" + cc, () => src.facts(cc));
    const rt = lazy("routes:" + cc, () => src.routes(cc));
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
      ${part("warn", "Official travel warnings", (l => (l.length || a ? html`${l.map(w => html`<div class="fed"><strong>${ext(w.url, w.by)}</strong><span>${an.end(w.words)}</span><small>${w.note ? `Latest change, ${ago(w.changed)}: ${an.end(w.note)}` : `Updated ${ago(w.changed)}.`}${w.old ? ` This government's list was last published ${ago(Date.parse(w.old))}, so it may be out of date and isn't counted.` : ""}</small></div>`)}${a && a.level === undefined ? html`<p class="meta">Checking the UK's current level.</p>` : ""}` : ""))(warningsFor(cc, D)))}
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
                </button>`)(D.regional.filter(x => x.cc === cc && x.score))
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
  },
  story(id) {
    const s = D.stories.find(x => x.id === id) || D.stories.find(x => x.items.some(i => i.url === id));
    if (!s) return null;
    const w = standing(s);
    const hours = Math.max(1, Math.round((s.last - s.first) / 36e5));
    return {
      title: s.title,
      at: s.place && !s.place.rough ? s.place : null,
      fly: s.place ? [s.place, s.place.rough ? 3.2 : 5] : null,
      color: ["var(--quiet)", "#ff9d3d", "#8fc3e8", "#6fb1e4"][w.level],
      save: { place: w.text, url: s.url, time: s.first },
      country: s.place?.cc,
      sub: `${w.text}. First seen ${ago(s.first)}`,
      body: html`${w.level === 0 ? html`<p class="why">No other newsroom we follow has this yet. Treat it as unconfirmed.</p>` : ""}${s.claims ? html`<p class="meta">${s.claims} of ${plural(s.items.length, "post")} ${s.claims === 1 ? "passes" : "pass"} on accusations or claims, not established facts.</p>` : ""}${s.official ? html`<button class="btn" data-open="event:${s.official.id}">See the official entry</button>` : ""}
      ${part(
        "latest",
        "Latest posts",
        html`<ul class="reports">
            ${s.items.slice(0, 30).map(report)}
          </ul>
          ${s.items.length > 30 ? html`<p class="meta">and ${s.items.length - 30} more over ${plural(hours, "hour")}</p>` : ""}`,
        s.items.length,
      )}
      ${part(
        "who",
        "Who is reporting it",
        s.outlets.length > 1
          ? html`<p>${s.outlets.join(", ")}</p>
              <p class="meta">
                Newsrooms often repeat each other or the same agency, so this isn't a count of independent
                confirmations.
              </p>`
          : "",
        s.outlets.length,
      )}
      ${part(
        "sharing",
        "What people are sharing about it",
        s.links.length
          ? html`<ul class="reports">
              ${s.links.map(l => html`<li>${ext(l.url, l.title)}<small>${l.outlet}, shared by ${plural(l.accounts, "person", "people")} on Mastodon</small></li>`)}
            </ul>`
          : "",
      )}
      ${posts(
        s.rolling
          ? ctry.get(s.rolling)?.name || s.title
          : s.title
              .split(/\s+/)
              .filter(x => /^\p{Lu}/u.test(x))
              .slice(0, 3)
              .join(" ") || s.title.slice(0, 40),
      )}`,
    };
  },
  region(id) {
    if (!areas) {
      loadRegional().then(
        () => {
          if (ref === "region:" + id) openRef(ref);
        },
        () => {},
      );
      return { title: "Loading region", sub: "Fetching borders", color: "var(--line)", body: "" };
    }
    const a = area(id);
    if (!a) return null;
    const land = ctry.get(a.cc)?.name || "";
    const r = D.regional.find(x => x.id === id);
    const whole = rated(a.cc);
    const here = o => areaAt(o.lon, o.lat, { cc: a.cc }) === a;
    const ev = D.events
      .filter(e => e.cc === a.cc && (e.ongoing || Date.now() - e.time < 7 * 864e5) && placed(e) === a && !e.declared)
      .sort((x, y) => y.sev - x.sev || y.time - x.time);
    const sig = D.quiet.flatMap(q => q.signals.filter(s => wired(s) === a).map(s => ({ q, s })));
    const wide = D.quiet.filter(q => !q.known && q.cc === a.cc && q.signals.some(s => s.whole));
    const soes = declared(a.cc).filter(e => areaAt(e.lon, e.lat, { cc: a.cc }) === a);
    const post =
      a.cc === "US" &&
      STATES.US.split("|")
        .find(x => x.slice(3) === a.name)
        ?.slice(0, 2);
    const fed = post ? lazy("fema:" + post, () => fema(post)) : null;
    const near = [...D.regions, ...D.pops].filter(n => Math.abs(n.lat - a.lat) < 30 && areaAt(n.lon, n.lat) === a);
    const plants = D.plants.filter(p => p.cc === a.cc && here(p));
    const toll = D.deaths?.regions[id];
    const lost = D.deaths?.unplaced[a.cc];
    const vague = D.events.filter(e => e.cc === a.cc && e.rough && e.items).reduce((n, e) => n + e.count, 0);
    const codes = lazy("codes:" + a.cc, () => regionCodes(a.cc));
    const code = codes.data?.[a.id.split("-").pop()];
    const live = code ? lazy("signal:" + code, () => regionSignal(code)) : null;
    const slug = D.advice[a.cc]?.slug;
    const words = slug ? lazy("words:" + slug, () => src.adviceText(slug)) : null;
    const told = words?.data ? adviceNaming(a, words.data) : [];
    const line = (l, what) => {
      if (l.length < 4) return "";
      const top = [...l].sort((x, y) => x.n - y.n)[Math.floor(l.length * 0.9)].n;
      const now = l.at(-1).n;
      const pc = Math.round((now / (top || 1)) * 100);
      if (top < 20) return html`<p class="meta">${what}: too few here to measure.</p>`;
      return html`<p class="meta">
          ${what}:
          ${pc < 80 ? html`<strong class="bad">${pc}% of its usual high</strong>` : `${Math.min(100, pc)}% of its usual high`},
          past two days.
        </p>
        ${spark(l, `${what} over two days, now ${pc}% of the usual high`, true)}`;
    };
    return {
      title: a.name,
      at: null,
      area: a,
      fly: [a, a.box[2] - a.box[0] > 12 ? 3.6 : 5],
      color: r?.level.sev ? r.level.color : "var(--line)",
      save: { place: land + (r ? `, risk ${r.score} of 100` : "") },
      country: a.cc,
      sub: r
        ? `${land}. Risk ${r.score} of 100, ${r.level.name.toLowerCase()}, ${change(r.change)}`
        : `${land}. Nothing recorded here`,
      body: html`${a.note ? html`<p class="alarm calm">${a.note}</p>` : ""}${r?.parts.length ? part("why", "Why this rating", scores(r, "region:" + a.id)) : ""}
        ${part("soe", "State of emergency", soes.length ? soes.map(soeRow) : "", soes.some(e => !e.declared.ended) ? "in force" : "")}
        <p class="meta">
          ${r?.score >= 15 ? "" : "Nothing recorded doesn't mean safe. "}${vague ? `${plural(vague, "recent report")} about ${land} didn't name a region, so ${vague === 1 ? "it isn't" : "they aren't"} counted here.` : ""}
        </p>
        ${
          toll
            ? part(
                "toll",
                "Deaths from organised violence",
                html`<p>
                    <strong>${toll[0].toLocaleString("en")} deaths</strong> in ${plural(toll[1], "recorded event")},
                    ${span(D.deaths)}.
                  </p>
                  ${toll[2].length ? html`<p class="meta">Deadliest between: ${toll[2].join("; ")}.</p>` : ""}
                  <p class="meta">
                    From the ${ext("https://ucdp.uu.se", "Uppsala Conflict Data Program")}. Early figures that can
                    change.${lost ? ` Another ${lost[0].toLocaleString("en")} deaths in ${land} couldn't be tied to a region.` : ""}
                  </p>`,
                toll[0].toLocaleString("en"),
              )
            : ""
        }
        ${
          r?.signs
            ? part(
                "home",
                "Government warning signs here",
                html`${Object.entries(r.signs).map(
                    ([k, l]) =>
                      html`<div class="sign on"><strong>${SIGNS[k].name}</strong></div>
                        <ul class="reports">
                          ${l.slice(0, 5).map(report)}
                        </ul>`,
                  )}
                  <p class="meta">
                    Reports from the past 14 days that name a place here. Software picks them out, so check the wording.
                  </p>`,
              )
            : ""
        }
        ${part(
          "rnet",
          "Internet",
          html`${
            sig.length
              ? html`<ul class="reports">
                  ${sig.map(({ q, s }) => html`<li><button class="pin" data-open="quiet:${q.id}">${s.says}</button><small>${s.known ? "Long-running" : ago(s.since)}</small></li>`)}
                </ul>`
              : html`<p class="meta">No unusual drop detected here.</p>`
          }${wide.map(quietRow)}${live?.data ? html`${line(live.data.pings, "Networks answering")}${line(live.data.routes, "Internet routes")}` : html`<p class="meta">${codes.busy || live?.busy ? "Loading live signals." : "No live signal is available for this region."}</p>`}${
            near.length
              ? html`<table class="tbl">
                  ${near.slice(0, 20).map(
                    n =>
                      html`<tr>
                        <td><button class="pin" data-open="node:${n.id}">${n.net}, ${n.name}</button></td>
                        <td class="${n.state === "down" ? "bad" : ""}">${n.words}</td>
                      </tr>`,
                  )}
                </table>`
              : html`<p class="meta">No Cloudflare site or cloud region is based here.</p>`
          }`,
          sig.some(x => !x.s.known) ? "drop detected" : "",
        )}
        ${
          fed
            ? part(
                "fema",
                "Federal declarations",
                html`${fed.data?.length ? fed.data.slice(0, 10).map(x => html`<div class="fed"><strong>${ext(x.url, `${x.type}: ${x.title}`)}</strong><small>Declared ${ago(x.declared)}, for ${plural(x.areas, "county or area", "counties or areas")}. ${x.to ? "The event ended " + ago(x.to) : "The event is still going"}.</small></div>`) : html`<p class="meta">${fed.busy ? "Asking FEMA." : fed.failed ? "FEMA can't be reached right now." : "FEMA has declared nothing here in the past four months."}</p>`}
                  <p class="meta">
                    FEMA often approves aid months after a disaster, so these don't affect the rating.
                  </p>`,
                fed.data?.length || "",
              )
            : ""
        }
        ${part("events", "Events, past 7 days", ev.length ? html`${ev.slice(0, 12).map(eventRow)}${ev.length > 12 ? html`<p class="meta">and ${ev.length - 12} more</p>` : ""}` : "", ev.length || "")}
        ${part(
          "warn",
          "Official travel warning",
          D.advice[a.cc]
            ? html`${
                told.length
                  ? html`<ul class="reports">
                      ${told.map(t => html`<li>${t}</li>`)}
                    </ul>`
                  : html`<p class="meta">
                      ${words?.busy ? "Loading." : `The advice doesn't name ${a.name}. For all of ${land}: ${(D.advice[a.cc].words || ["checking"]).map(w => w.toLowerCase()).join(", ")}.`}
                    </p>`
              }${ext(D.advice[a.cc].url, "UK Foreign Office advice", "go")}`
            : "",
        )}
        ${part("sites", "Nuclear plants", plants.length ? plants.map(p => html`<button class="item" data-open="plant:${p.id}"><strong>${p.name}</strong><small>${D.near.some(n => n.plant.id === p.id) ? "Danger reported nearby" : "Nothing reported nearby"}</small></button>`) : "", plants.length || "")}
        ${part(
          "over",
          "Across " + land,
          whole
            ? html`${riskRow(whole)}
                <p class="meta">
                  Betting odds, the travel warning level and national policies cover the whole country, so they count
                  there and not here.
                </p>`
            : "",
        )}
        ${posts(a.name)}
        <p class="meta">Regional borders come from Natural Earth and some are a few years old.</p>`,
    };
  },
  soe() {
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
          No agency publishes one list of these, so software finds them in news articles and government pages people
          link to. A declaration needs a trusted site or two separate ones behind it. Some will be missing, and some may
          have ended without a headline. Without news, storms drop off after 14 days and others after 30.
        </p>
        <p>${ext("https://www.fema.gov/disaster/declarations", "FEMA's list of federal declarations", "go")}</p>`,
    };
  },
  plan() {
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
              ordinary policy, however disputed, including taxes, energy, schools, abortion, border rules and budget
              cuts. You may draw that line differently.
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
                    ${(p.second.stated || [p.second.acted])[0]} of ${(p.second.stated || [0, p.second.all])[1]}
                    proposals had been proposed, attempted or completed by
                    ${month(Date.parse(p.second.updated + "-01T00:00Z"))}.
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
          which opposes the plan. Each decides for itself what counts as carried out, and they count different things,
          so the totals don't match. An action matching a goal doesn't prove the plan caused it.
        </p>
        <p class="meta">
          These goals are federal, so they count for the country and not for single states. States are rated on warning
          signs reported there, such as troops sent to a city.
        </p>`,
    };
  },
  event(id) {
    const e = D.events.find(x => x.id === id);
    if (!e) return null;
    const town =
      (e.cat === "quake" ? e.place.split(/ of /).pop() : e.place).split(/[,;]/)[0].trim() || ctry.get(e.cc)?.name || "";
    const word =
      {
        quake: "earthquake",
        storm: "storm",
        weather: "warning",
        flood: "flood",
        fire: "fire",
        volcano: "volcano",
        drought: "drought",
        health: "outbreak",
      }[e.cat] || "";
    const plants = D.near.filter(n => n.hits.some(h => h.e.id === id));
    return {
      title: e.incidents?.length > 1 ? `${CATS[e.cat].name}: ${e.place}` : e.title,
      at: e,
      track: e.track,
      fly: [e, e.rough ? 3.2 : 5],
      color: SEV[e.sev].color,
      save: { place: e.place, url: e.url || e.items?.[0]?.url, time: e.time },
      country: e.cc,
      sub: `${e.incidents?.length > 1 ? `${e.incidents.length} events, latest ${when(e)}` : `${e.place}${e.place ? ", " : ""}${when(e)}`}. ${SEV[e.sev].name}`,
      body: html`${e.note ? html`<p>${e.note}</p>` : ""}${plants.map(n => html`<p class="alarm">${n.hits.find(h => h.e.id === id).d} km from <button class="pin" data-open="plant:${n.plant.id}">${n.plant.name} nuclear plant</button></p>`)}${
        e.facts.length
          ? html`<dl>
              ${e.facts.map(
                ([k, v]) =>
                  html`<dt>${k}</dt>
                    <dd>${v}</dd>`,
              )}
            </dl>`
          : ""
      }
      ${
        e.items
          ? html`${e.rough ? html`<p class="meta">The exact spot isn't known, so this is placed at the centre of the country.</p>` : ""}${(e.incidents || [e.items]).slice(0, 12).map(s => incident(s, e))}
              <p class="meta">
                Severity comes from the type of event, deaths and how far it spread. The number of sources only shows
                how well supported it is, and sources can repeat each other.
              </p>`
          : html`<p>
              ${ext(e.url, "Full report from " + e.src, "go")}${(e.also || []).map(([n, u]) => html`<br />${ext(u, "Also reported by " + n, "go")}`)}
            </p>`
      }
      ${part(
        "newsfor",
        "In the news",
        e.news?.length
          ? html`<ul class="reports">
              ${e.news.slice(0, 8).map(report)}
            </ul>`
          : "",
      )}${nearNet(e)}${posts(`${town} ${word}`.trim())}`,
    };
  },
  quiet(id) {
    const q = D.quiet.find(x => x.id === id);
    if (!q) return null;
    return {
      title: q.name + " has gone quiet",
      at: q,
      fly: [q, 4],
      color: "var(--quiet)",
      save: { place: q.name, time: q.since },
      country: q.cc,
      sub: q.known ? "Long-running" : "Started " + ago(q.since),
      body: html`${q.known ? html`<p>${q.known}</p>` : ""}
        <h3>What dropped</h3>
        <ul class="reports">
          ${q.signals.map(s => html`<li>${s.url ? ext(s.url, s.says) : s.says}<small>${s.known ? "" : ago(s.since)}${s.weak ? ". Weak signal on its own" : ""}</small></li>`)}
        </ul>
        ${
          q.known
            ? ""
            : html`<h3>Possible reasons nearby</h3>
                ${
                  q.causes.length
                    ? html`<ul class="reports">
                          ${q.causes.map(({ e }) => html`<li>${e.cat === "outage" ? ext(e.url, e.title) : html`<button class="pin" data-open="event:${e.id}">${e.title}</button>`}<small>${e.outlet || e.place}, ${when(e)}</small></li>`)}
                        </ul>
                        <p class="meta">Close in place and time. That doesn't prove a link.</p>`
                    : html`<p class="meta">
                        Nothing on this map explains it yet. It could be a power cut, a cable fault, a government
                        shutdown or a glitch in the data.
                      </p>`
                }`
        }${posts(q.name.split(",")[0] + " internet")}`,
    };
  },
  node(id) {
    const r = [...D.regions, ...D.pops].find(x => x.id === id);
    if (!r) return null;
    return {
      title: `${r.net}, ${r.name}`,
      at: r,
      fly: [r, 3],
      color: r.state === "down" ? "var(--quiet)" : "var(--ok)",
      sub: r.words + (r.ms ? ` in ${Math.round(r.ms)} ms from your connection` : ""),
      body: html`<dl>
          <dt>Code</dt>
          <dd>${r.code}</dd>
          ${
            r.since && r.state !== "ok"
              ? html`<dt>Since</dt>
                  <dd>${ago(r.since)}</dd>`
              : ""
          }
        </dl>
        ${r.known ? html`<p>${r.known}</p>` : ""}
        <p class="meta">
          ${r.net === "Cloudflare" ? "Reported by Cloudflare's status page." : "Tested directly from your browser every five minutes."}
        </p>
        ${(c =>
          c
            ? html`<h3>What ${r.net} says</h3>
                <p class="${c.kind === "clash" ? "why" : ""}">${c.text}</p>
                ${c.detail ? html`<p class="meta">Their notice: ${c.detail}</p>` : ""}${c.since ? html`<p class="meta">Since ${ago(c.since)}</p>` : ""}${ext(c.url, r.net + "'s status page", "go")}`
            : r.posted
              ? html`<p>${ext(r.posted.url, r.posted.text, "go")}</p>`
              : "")(compare(r, D.official))}`,
    };
  },
  plant(id) {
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
  },
  choke(name) {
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
  },
  link(id) {
    const l = D.links.find(x => x.id === id);
    if (!l) return null;
    const a = rel.actor(l.from);
    const b = rel.actor(l.to);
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
  },
  g(name) {
    const id = "g:" + name;
    const g = rel.actor(id);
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
  },
};
const parse = r => {
  const i = r.indexOf(":");
  return [r.slice(0, i), r.slice(i + 1)];
};
export const find = r => {
  const [k, id] = parse(r || "");
  return Object.hasOwn(KINDS, k) ? KINDS[k](id) : null;
};

let last = null;
export function draw() {
  const el = $("#insp");
  if (!ref) return;
  const v = find(ref);
  if (!v) {
    if (!last) return;
    return;
  }
  last = v;
  const saved = S.cases.some(c => c.id === ref);
  const watching = v.watch && S.watch.includes(v.watch);
  el.style.setProperty("--c", v.color);
  render(
    el,
    html`<div class="ihead">
        <h2 id="ititle">${v.title}</h2>
        <button class="icon" data-do="close" aria-label="Close details">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <p>${v.sub}</p>
        <div class="acts">
          ${v.watch ? html`<button class="btn${watching ? " solid" : ""}" data-do="watch" data-val="${v.watch}" aria-pressed="${!!watching}">${watching ? "Watching" : "Watch"}</button>` : ""}${v.save ? html`<button class="btn${saved ? " solid" : ""}" data-do="save" aria-pressed="${saved}">${saved ? "Saved" : "Save"}</button>` : ""}<button
            class="btn"
            data-do="share"
          >
            Copy link</button
          >${v.country && ctry.has(v.country) ? html`<button class="btn" data-open="country:${v.country}">${ctry.get(v.country).name}</button>` : ""}
        </div>
      </div>
      <div class="ibody">${v.body}</div>`,
  );
  setFocus({ at: v.at, area: v.area, track: v.track, actors: v.actors, link: v.link });
}
export function openRef(r, { move = true } = {}) {
  ref = r;
  last = null;
  const el = $("#insp");
  if (!r) {
    el.hidden = true;
    el._last = null;
    setFocus(null);
    document.body.classList.remove("has-insp");
    paintMap();
    emit("route");
    return true;
  }
  const v = find(r);
  if (!v) {
    ref = null;
    return false;
  }
  el.hidden = false;
  document.body.classList.add("has-insp");
  draw();
  el.scrollTop = 0;
  if (move && v.frame) frame(...v.frame);
  else if (move && v.fly) fly(...v.fly);
  paintMap();
  emit("route");
  return true;
}
document.addEventListener(
  "toggle",
  e => {
    const k = e.target.dataset?.part;
    if (!k) return;
    const was = openParts.has(k);
    e.target.open ? openParts.add(k) : openParts.delete(k);
    if ((k === "posts" || k === "goals") && e.target.open && !was) draw();
  },
  true,
);
