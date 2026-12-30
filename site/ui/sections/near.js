// "Near you" in the digest: the next two days, a row of plain checks, the bigger stories that could reach one place, and its local news.
import { S, D, HEALTH } from "../../core/state.js";
import { html } from "../../core/html.js";
import { DAY, ago, plural } from "../../core/time.js";
import { ctry, searchPlaces } from "../../core/geo.js";
import { areaAt } from "../../core/areas.js";
import { visit } from "../../feeds/here.js";
import { checks, reaches, localNews, listed, covered } from "../../intel/near.js";
import { end } from "../../intel/analysis.js";
import { ext } from "../parts.js";
import { local } from "./shared.js";

const NUM = "no one two three four five six seven eight nine ten".split(" ");
const word = n => NUM[n] || String(n);
const cap = s => s[0].toUpperCase() + s.slice(1);
/** What to say when a check's feeds give nothing: null if any works, or whether to wait or give up. */
const blind = (...ids) => {
  const l = ids.map(i => HEALTH[i]?.state || "wait");
  return l.includes("good") ? null : l.includes("wait") ? "Checking" : "Can’t check right now";
};
/** What to call the place. A device only gives a point, so the weather service's name for it is better than the nearest city's. */
export const called = p => (p.found && D.here?.key === `${p.lat},${p.lon}` && D.here.data?.city) || p.name;

/** A time where the place is, with the day unless it's today. */
function at(t, tz) {
  const day = x => new Date(x).toLocaleDateString("en-US", { weekday: "short", timeZone: tz });
  const d = new Date(t);
  const m = +d.toLocaleTimeString("en-US", { minute: "numeric", timeZone: tz });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", ...(m && { minute: "2-digit" }), timeZone: tz });
  return Math.abs(t - Date.now()) < DAY && day(t) === day(Date.now()) ? time : `${day(t)} ${time}`;
}
const COLOR = { 1: "var(--sand)", 2: "var(--warm)", 3: "var(--hot)" };
/** One warning: what, where, and a bar for how long it lasts. The words say it all too. */
function bar(w, parts, tz) {
  const from = parts[0].from;
  const span = parts.at(-1).to - from;
  const pc = t => Math.min(100, Math.max(0, ((t - from) / span) * 100));
  const now = Date.now();
  const a = pc(Math.max(w.from, now));
  const b = Math.max(a + 2, pc(w.until));
  const late = w.from > now + 6e4;
  const says = w.open ? "No end given" : late ? `${at(w.from, tz)} to ${at(w.until, tz)}` : `until ${at(w.until, tz)}`;
  const place = b - a >= (late ? 55 : 42) ? "within" : b < 58 ? "after" : "before";
  const more = w.where.length - 1;
  return html`<li>
    <div>
      <b>${ext(w.url, w.title)}</b
      ><span>${w.here ? "Where you are" : w.where[0] + (more > 0 ? ` and ${plural(more, "more area")}` : "")}</span>
    </div>
    <div class="term">
      <i style="left:${a.toFixed(1)}%;width:${(b - a).toFixed(1)}%;background:${COLOR[w.sev]}"></i
      ><span
        class="${place}"
        style="${place === "after" ? `left:${b.toFixed(1)}%` : place === "before" ? `right:${(100 - a).toFixed(1)}%` : `right:${(100 - b).toFixed(1)}%`}"
        >${says}</span
      >
    </div>
  </li>`;
}
/** Warnings to show: from the exact spot where that's possible, or from the European feeds. Undefined when none can be read there. */
function warningsHere(p) {
  const kind = covered(p.cc, D);
  if (kind === "exact") return D.here?.data?.warnings;
  return kind ? listed(p, D) : undefined;
}
function days(p, data, list) {
  const kind = covered(p.cc, D);
  const none = !kind
    ? `Official warnings for ${ctry.get(p.cc)?.name || "this country"} can’t be read by this site. Check your weather service.`
    : !list
      ? "Warnings can’t be read right now. This page keeps trying."
      : list.length
        ? ""
        : `No official ${kind === "exact" ? "" : "orange or red "}weather warnings here or nearby.`;
  const l = (list || []).slice(0, 6);
  return html`<section class="days" aria-label="The next two days">
    <div class="ahead">
      <div>
        <h3>The next two days</h3>
        <p class="soft">${l.length ? "Warnings, and when they end" : "Forecast and warnings"}</p>
      </div>
      <ol>
        ${data.parts.map(
          h =>
            html`<li>
              <b>${h.name}</b><span>${h.sky || (data.forecast ? "" : "No forecast")}</span
              ><small>${h.temp || ""}</small>
            </li>`,
        )}
      </ol>
    </div>
    ${
      l.length
        ? html`<ul class="terms">
            ${l.map(w => bar(w, data.parts, data.tz))}
          </ul>`
        : ""
    }
    ${none ? html`<p class="none">${none}</p>` : ""}
    ${(list || []).length > l.length ? html`<p class="soft">${plural(list.length - l.length, "more warning")} nearby, all at lower levels or ending later.</p>` : ""}
  </section>`;
}

const ICON = {
  alert: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.5L23 21.5H1z" fill="var(--warm)" />
    <path d="M12 9.5v5.5M12 18.2v.2" stroke="#1a1405" stroke-width="2.6" stroke-linecap="round" />
  </svg>`,
  look: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.5L23 21.5H1z" fill="var(--sand)" />
    <path d="M12 9.5v5.5M12 18.2v.2" stroke="#1a1405" stroke-width="2.6" stroke-linecap="round" />
  </svg>`,
  ok: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M4 12.5l5 5L20 6.5"
      fill="none"
      stroke="#8fbbdb"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>`,
  none: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3.5 3" />
    <path d="M8 12h8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
  </svg>`,
};
const SAID = { alert: "Needs attention", look: "Worth a look", ok: "Clear", none: "Can’t tell" };
const check = c =>
  html`<li class="${c.state}">
    <span class="what">${c.name}</span>
    <span class="say"
      >${ICON[c.state]}<b
        ><span class="sr">${SAID[c.state]}: </span
        >${c.ref ? html`<button class="dl" data-open="${c.ref}">${c.say}</button>` : c.url ? ext(c.url, c.say) : c.say}</b
      ></span
    >
    <span class="more">${c.more || ""}</span>
  </li>`;

/** One or two sentences: the warning that covers the place, or the gravest one close by, then how the checks came out. */
function lead(p, list, all, tz) {
  const here = (list || []).filter(w => w.here);
  const near = (list || []).filter(w => !w.here);
  const grave = near.find(w => w.sev > 1);
  const first = here.length
    ? `${here.length === 1 ? `One ${here[0].sev === 1 ? "minor " : here[0].sev === 3 ? "severe " : "serious "}warning covers` : `${cap(word(here.length))} warnings cover`} you: ${here
        .map(w => w.title.toLowerCase())
        .slice(0, 3)
        .join(", ")}${here.length === 1 && !here[0].open ? `, until ${at(here[0].until, tz)}` : ""}.`
    : grave
      ? `No warning covers you. The most serious one nearby is a ${grave.title.toLowerCase()} for ${grave.where[0]}.`
      : list
        ? near.length
          ? `No warning covers you, and the ${near.length === 1 ? "one" : word(near.length)} nearby ${near.length === 1 ? "is" : "are"} minor.`
          : "No official weather warnings here or nearby."
        : "";
  const n = k => all.filter(c => k.includes(c.state)).length;
  const bad = n(["alert", "look"]);
  const blind = n(["none"]);
  // Danger that has already happened comes before any forecast.
  const alarm = all.find(c => c.state === "alert");
  const news = alarm
    ? alarm.name === "Violence and accidents"
      ? `${end(alarm.say)} ${cap(alarm.more).split(/(?<=\.) /)[0]}`
      : end(`${alarm.name}: ${alarm.say[0].toLowerCase()}${alarm.say.slice(1)}`)
    : "";
  const second = `Of ${word(all.length)} ${first ? "other " : ""}checks, ${word(n(["ok"]))} ${n(["ok"]) === 1 ? "is" : "are"} clear${bad ? `, ${word(bad)} ${bad === 1 ? "needs" : "need"} a look` : ""}${blind ? ` and ${word(blind)} can’t be made` : ""}.`;
  return [news, first, second].filter(Boolean).join(" ");
}

/** Choose a place, by device or by name. */
export function ask() {
  const { towns = [] } = local.place ? searchPlaces(local.place, 6) : {};
  const from = t =>
    [areaAt(t.lon, t.lat, { cc: t.cc })?.name, ctry.get(t.cc)?.name]
      .filter((x, i, l) => x && x !== t.name && l.indexOf(x) === i)
      .join(", ");
  return html`<div class="ask">
    <p class="intro">
      See the warnings where you are, what’s happening close by, and the bigger stories that could reach you.
    </p>
    <button class="btn solid" data-do="locate" ${local.locating ? "disabled" : ""}>
      ${local.locating ? "Finding you" : "Use my location"}
    </button>
    <form id="placeform">
      <label for="place">Or choose a city or town</label>
      <input
        id="place"
        type="text"
        value="${local.place || ""}"
        data-local="place"
        placeholder="Seattle"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        maxlength="60"
      />
    </form>
    <div aria-live="polite">
      ${
        towns.length
          ? html`<ul class="towns">
              ${towns.map(
                t =>
                  html`<li>
                    <button data-do="place" data-val="${JSON.stringify([t.lat, t.lon, t.cc, t.name])}">
                      <b>${t.name}</b> ${from(t)}
                    </button>
                  </li>`,
              )}
            </ul>`
          : local.place?.length > 2
            ? html`<p class="soft">No match. Small towns may be missing, so try the nearest larger one.</p>`
            : ""
      }${local.placeMsg ? html`<p class="soft">${local.placeMsg}</p>` : ""}
    </div>
    <p class="soft">
      Your place is saved on this device only. To get the forecast, warnings and small earthquakes for it, your browser
      asks the weather services and the US Geological Survey about that spot, rounded to about a mile.
    </p>
    ${S.place ? html`<p><button class="link" data-do="unplace">Forget this place</button></p>` : ""}
  </div>`;
}
const row = (title, why, by) =>
  html`<article>
    <h4>${title}</h4>
    ${why ? html`<p>${why}</p>` : ""}
    <p class="soft">${by}</p>
  </article>`;

export function near() {
  const p = S.place;
  if (!p || local.placing) return ask();
  visit(p);
  const h = D.here;
  if (!h?.data)
    return html`<p class="intro">
      ${h?.failed ? "This place can’t be looked up right now. This page keeps trying by itself." : `Checking around ${p.name}.`}
    </p>`;
  const { data } = h;
  const list = warningsHere(p);
  const all = checks(p, D, blind);
  const far = reaches(p, D);
  const news = localNews(p, D);
  const abroad = !p.found && !data.tz;
  return html`<p class="intro">${lead(p, list, all, data.tz)}</p>
    ${days(p, data, list)}
    <section>
      <h3>Everything else checked</h3>
      <ul class="checks">
        ${all.map(check)}
      </ul>
    </section>
    <div class="cols even">
      <section>
        <h3>Could reach you</h3>
        <p class="soft">Bigger stories with a link to where you are.</p>
        ${far.length ? far.map(({ s, why }) => row(html`<button class="dl" data-open="story:${s.id}">${s.title}</button>`, why, plural(s.outlets.length, "newsroom"))) : html`<p class="none">Nothing right now.</p>`}
      </section>
      <section>
        <h3>Local news</h3>
        <p class="soft">Recent posts about ${called(p)}, or from newsrooms there.</p>
        ${news.length ? news.map(r => row(ext(r.url, end(r.text)), "", `${r.outlet}, ${ago(r.time)}`)) : html`<p class="none">None in the past two days from the newsrooms this site follows.</p>`}
      </section>
    </div>
    <p class="note">
      Clear means that no source this site reads has reported anything. It doesn’t mean that nothing is happening, and
      this isn’t an official warning service. Forecasts come from the
      ${covered(p.cc, D) === "exact" && p.cc === "US" ? "US National Weather Service" : "Norwegian Meteorological Institute"}.${abroad ? " Times are in your own time zone." : ""}
    </p>`;
}
