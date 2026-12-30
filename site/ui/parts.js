// Small pieces shared by the lists and the details panel.
import { CATS, SEV } from "../config.js";
import { S, D } from "../core/state.js";
import { html, url } from "../core/html.js";
import { ago, when, plural, updown } from "../core/time.js";
import { pct } from "../intel/analysis.js";
import { SIGNS } from "../intel/home.js";
import { actor, LINK_WORDS } from "../intel/relations.js";
import { ctry } from "../core/geo.js";
import { standing } from "../intel/stories.js";
import { describe, backing, supporters } from "../intel/incidents.js";
import { naming } from "../intel/naming.js";

const EXT = "noopener noreferrer";
export const glyph = c =>
  html`<svg class="g${CATS[c].fill ? " f" : ""}" viewBox="0 0 24 24" aria-hidden="true">
    <path d="${CATS[c].d}" />
  </svg>`;
export const ext = (u, text, cls = "") =>
  html`<a href="${url(u)}" target="_blank" rel="${EXT}" class="${cls}">${text}</a>`;
export const seg = (name, cur, opts, label) =>
  html`<div class="seg" role="group" aria-label="${label}">
    ${opts.map(([v, t, c]) => html`<button data-set="${name}" data-val="${v}" aria-pressed="${String(v) === String(cur)}">${c ? html`<i style="background:${c}"></i>` : ""}${t}</button>`)}
  </div>`;
/** Who is behind a map marker, in a few words: how many events it holds, or how many sources its one event has. */
export const sourced = e => {
  const n = e.incidents?.length || 1;
  const s = supporters(e.items);
  return n > 1 ? plural(n, "event") : s.length > 1 ? plural(s.length, "source") : `only ${s[0] || "one report"}`;
};
/** One declared emergency: where, why, and whether it's still in force. */
export const soeRow = e => {
  const d = e.declared;
  return html`<button
    class="item soe"
    data-open="event:${e.id}"
    style="--c:${d.ended ? "var(--line)" : SEV[e.sev].color}"
  >
    <strong>${e.title}</strong
    ><small
      >${d.ended ? `Reported lifted ${ago(d.ended)}` : `Declared about ${ago(d.since)}${d.until ? `, in force until ${new Date(d.until).toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" })}` : ""}`}.
      ${plural(d.sources.length, "site")}</small
    >
  </button>`;
};
/** Every declared emergency, state-wide and newest first. */
export const declared = cc =>
  D.events
    .filter(e => e.declared && (!cc || e.cc === cc))
    .sort(
      (a, b) =>
        !!a.declared.ended - !!b.declared.ended ||
        a.declared.local - b.declared.local ||
        b.declared.since - a.declared.since,
    );
export const eventRow = e =>
  html`<button class="row" data-open="event:${e.id}" style="--c:${SEV[e.sev].color}">
    ${glyph(e.cat)}<span
      ><strong>${e.title}</strong
      ><span class="meta">${e.place}${e.place ? ", " : ""}${when(e)}${e.items ? ", " + sourced(e) : ""}</span></span
    >
  </button>`;
export const change = n => (Math.abs(n) >= 3 ? updown(n) + " in a day" : "steady");
export const riskRow = r =>
  html`<button class="risk" data-open="country:${r.cc}" style="--c:${r.level.color}">
    <span class="rn">${r.name}${S.watch.includes(r.cc) ? html` <em title="On your watchlist">Watching</em>` : ""}</span
    ><span class="rl"><i class="dot"></i>${r.level.name}</span><b>${r.score}</b
    ><span class="meter"><i style="width:${r.score}%"></i></span><span class="ch">${change(r.change)}</span>
  </button>`;
export const regionRow = r =>
  html`<button class="risk" data-open="region:${r.id}" style="--c:${r.level.color}">
    <span class="rn">${r.name}<small>${ctry.get(r.cc)?.name || ""}</small></span
    ><span class="rl"><i class="dot"></i>${r.level.name}</span><b>${r.score}</b
    ><span class="meter"><i style="width:${r.score}%"></i></span><span class="ch">${change(r.change)}</span>
  </button>`;
/** Three-part bar: done, under way, not started. The numbers are always written out beside it. */
export const stack = (x, name) =>
  html`<span
    class="stack"
    role="img"
    aria-label="${name}: ${x.done} carried out, ${x.going} under way, ${x.all - x.done - x.going} not started"
    >${[
      ["a", x.done],
      ["b", x.going],
      ["", x.all - x.done - x.going],
    ].map(([c, n]) => (n > 0 ? html`<i class="${c}" style="flex:${n}"></i>` : ""))}</span
  >`;
export const planCard = p =>
  p
    ? html`<h3 class="sub">Project 2025 in the United States</h3>
        <button class="item" data-open="plan:p2025">
          <strong>${p.done} of ${p.all} goals carried out, ${p.going} under way</strong>${stack(p, "All goals")}<small
            >Counted by volunteers at the Project 2025 Tracker, last updated ${ago(p.updated)}.</small
          >
        </button>`
    : "";
export const market = m =>
  html`<a class="mkt" href="${url(m.url)}" target="_blank" rel="${EXT}"
    ><strong>${m.title}</strong><b>${pct(m.p)}</b
    ><span class="meter"><i style="width:${Math.max(1, m.p * 100)}%"></i></span
    ><span class="meta"
      >${Math.abs(m.day) >= 0.01 ? updown(Math.round(m.day * 100)) + (Math.abs(Math.round(m.day * 100)) === 1 ? " point" : " points") + " in a day" : "steady"},
      $${m.vol >= 1e6 ? (m.vol / 1e6).toFixed(1) + "M" : Math.round(m.vol / 1e3) + "K"} traded
      today${m.options > 1 ? `, one of ${m.options} dates or options` : ""}</span
    ></a
  >`;
export const linkText = l => `${actor(l.from).name}: ${LINK_WORDS[l.type]} ${actor(l.to).name}`;
export const linkRow = l =>
  html`<button class="lrow t-${l.type}" data-open="link:${l.id}">
    <i></i><span>${linkText(l)}</span><b>${l.n}</b>
  </button>`;
export const report = i =>
  html`<li>
    ${ext(i.url, i.text)}<small>${[i.outlet, i.via && "via " + i.via].filter(Boolean).join(" ")}, ${when(i)}</small>
  </li>`;
/** Small columns. Every bar carries its number, so nothing depends on hovering. */
export function bars(rows, sum) {
  const top = Math.max(1, ...rows.map(r => r.n));
  return html`<div class="bars" role="img" aria-label="${sum + ": " + rows.map(r => `${r.long} ${r.n}`).join(", ")}">
    ${rows.map(r => html`<div title="${r.long}: ${r.n}"><b>${r.n || (rows.length > 7 ? "" : 0)}</b><i style="height:${Math.round((r.n / top) * 46)}px"></i><span>${r.name}</span></div>`)}
  </div>`;
}
/** A single line over time, with first and last values named in words. Scaled to its own range, or from zero so small wobbles look small. */
export function spark(points, label, zero = false) {
  const lo = zero ? 0 : Math.min(...points.map(p => p.n));
  const hi = Math.max(...points.map(p => p.n));
  const h = 40;
  const w = 340;
  const y = n => (hi === lo ? h / 2 : 3 + (1 - (n - lo) / (hi - lo)) * (h - 6));
  return html`<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${label}">
    <path
      d="${points.map((p, i) => (i ? "L" : "M") + ((i / (points.length - 1)) * w).toFixed(1) + " " + y(p.n).toFixed(1)).join("")}"
    />
  </svg>`;
}
/** How many newsrooms, as filled blocks, so one-source stories stand out at a glance. */
const blocks = (level, text) => html`<span class="srcs l${level}"><i></i><i></i><i></i>${text}</span>`;
const weight = s => blocks(standing(s).level, standing(s).text);
/** One event inside a map marker: what it was, how well supported it is, and its reports. */
export function incident(items, e) {
  const d = describe(items, e.cat);
  const all = [...items].sort((a, b) => b.time - a.time);
  return html`<section class="inc">
    <h3>${naming(d, e.place, e.rough)}</h3>
    ${blocks(
      d.claims || d.support < 2 ? 0 : d.support === 2 ? 2 : 3,
      backing(d).replace(/^./, c => c.toUpperCase()),
    )}
    <ul class="reports">
      ${all.slice(0, 5).map(report)}
    </ul>
    ${
      all.length > 5
        ? html`<details class="plain">
            <summary>${plural(all.length - 5, "more report")}</summary>
            <ul class="reports">
              ${all.slice(5, 40).map(report)}
            </ul>
          </details>`
        : ""
    }
  </section>`;
}
export const storyRow = (s, big) =>
  html`<button class="story${big ? " big" : ""}${Date.now() - s.first < 36e5 ? " new" : ""}" data-open="story:${s.id}">
    ${Date.now() - s.first < 36e5 ? html`<em>New</em>` : ""}<strong>${s.title}</strong>${weight(s)}<small
      >${s.items.length > 1 ? `${plural(s.items.length, "post")}, latest ${ago(s.last)}` : ago(s.last)}${s.place ? `. ${s.place.name}` : ""}</small
    >
  </button>`;
export const clashRow = c =>
  html`<button class="item clash${c.old ? " old" : ""}" data-open="${c.id}">
    <strong>${c.title}</strong><span>${c.text}</span>${c.since ? html`<small>Since ${ago(c.since)}</small>` : ""}
  </button>`;
export const quietRow = q =>
  html`<button class="quiet${q.known ? " old" : ""}" data-open="quiet:${q.id}">
    <h3>${q.name}</h3>
    ${q.signals.slice(0, 3).map(s => html`<p>${s.says}</p>`)}${q.signals.length > 3 ? html`<p>and ${plural(q.signals.length - 3, "more signal")}</p>` : ""}
    <p class="meta">${q.known ? "Long-running" : "Started " + ago(q.since)}</p>
    ${q.known ? html`<p class="meta">${q.known}</p>` : q.causes.length ? html`<p class="why">Possibly: ${q.causes[0].e.title}, ${when(q.causes[0].e)}</p>` : html`<p class="why none">Nothing reported nearby yet</p>`}
  </button>`;
/** The five warning signs as a ladder: which are reported and which aren't. */
const ladder = h =>
  html`<div class="ladder" role="img" aria-label="${h.kinds.length} of 5 warning signs">
    ${Object.entries(SIGNS).map(([k, s]) => html`<i class="${h.signs[k] ? "on" : ""}" title="${s.name}"></i>`)}
  </div>`;
export const homeRow = h =>
  html`<button class="act" data-open="country:${h.cc}">
    <strong>${h.name}</strong>${ladder(h)}<span
      >${h.kinds.map(k => SIGNS[k].name).join(", ")}.
      ${h.last ? `${h.n ? plural(h.n, "report") : "Internet drop"}, latest ${ago(h.last)}.` : ""}${h.lasting ? ` ${plural(h.lasting, "lasting policy", "lasting policies")}.` : ""}</span
    >
  </button>`;
export const empty = t => html`<p class="empty">${t}</p>`;
export const rated = cc => D.ratings.find(r => r.cc === cc);
