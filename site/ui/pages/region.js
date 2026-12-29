// Everything known about one state, province or region.
import { STATES } from "../../config.js";
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { SIGNS } from "../../intel/home.js";
import { adviceText } from "../../feeds/advice.js";
import { regionCodes, regionSignal } from "../../feeds/network.js";
import { loadRegional } from "../../feeds/local.js";
import { fema } from "../../feeds/context.js";
import { areas, area, areaAt } from "../../core/areas.js";
import { placed, wired, adviceNaming, span } from "../../intel/regional.js";
import { ext, eventRow, report, spark, quietRow, change, soeRow, declared, rated, riskRow } from "../parts.js";
import { ref, openRef } from "../details.js";
import { lazy, part, posts, scores } from "./shared.js";

export function regionPage(id) {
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
  const words = slug ? lazy("words:" + slug, () => adviceText(slug)) : null;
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
                <p class="meta">FEMA often approves aid months after a disaster, so these don't affect the rating.</p>`,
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
}
