// One box to find or do anything.
import { SECTIONS, LAYERS, PRESETS } from "../config.js";
import { S, D } from "../core/state.js";
import { html, render } from "../core/html.js";
import { when } from "../core/time.js";
import { norm, searchPlaces, ctry } from "../core/geo.js";
import { areas } from "../core/areas.js";
import { loadRegional } from "../feeds/local.js";
import { pct } from "../intel/analysis.js";
import { rated } from "./parts.js";

const $ = s => document.querySelector(s);
let items = [];
let cur = 0;
let act = () => {};
const COMMANDS = () => [
  ...Object.entries(SECTIONS).map(([k, s]) => ({ t: "Go to " + s.name, d: { goto: k } })),
  ...Object.keys(PRESETS).map(p => ({ t: `Show the ${p.toLowerCase()} view`, d: { do: "preset", val: p } })),
  ...Object.entries(LAYERS).map(([k, l]) => ({
    t: `${S.layers.includes(k) ? "Hide" : "Show"} ${l.name[0].toLowerCase() + l.name.slice(1)}`,
    d: { layer: k },
  })),
  { t: S.split ? "Show whole countries" : "Break down by region", d: { do: "regions" } },
  ...(D.blueprint ? [{ t: "Project 2025 progress", d: { open: "plan:p2025" } }] : []),
  { t: "Copy situation report", d: { do: "report-copy" } },
  { t: "Play the time strip", d: { do: "play" } },
  { t: "How ratings work", d: { do: "how" } },
  { t: "Feed status", d: { do: "health" } },
];
function find(q) {
  const k = norm(q);
  const has = s => norm(s).includes(k);
  const out = [];
  const add = (group, l) => l.length && out.push([group, l]);
  if (!k) {
    add(
      "Try",
      [
        {
          t: "Your highest risk country",
          s: D.ratings[0]?.name,
          d: D.ratings[0] && { open: "country:" + D.ratings[0].cc },
        },
        ...COMMANDS().slice(0, 6),
      ].filter(x => x.d),
    );
    return out;
  }
  const { lands = [], towns = [] } = searchPlaces(q);
  add(
    "Countries",
    lands.map(c => {
      const r = rated(c.cc);
      return { t: c.name, s: r ? `Risk ${r.score}` : "", d: { open: "country:" + c.cc } };
    }),
  );
  if (!areas && k.length > 2)
    loadRegional().then(
      () => {
        if (!$("#hits").hidden) draw();
      },
      () => {},
    ); // so regions show up in later searches too
  add(
    "Regions",
    (areas || [])
      .filter(a => k.length > 2 && (norm(a.name).startsWith(k) || a.also.some(n => n.startsWith(k))))
      .sort((a, b) => norm(b.name).startsWith(k) - norm(a.name).startsWith(k))
      .slice(0, 5)
      .map(a => {
        const r = D.regional.find(x => x.id === a.id);
        return {
          t: `${a.name}, ${ctry.get(a.cc)?.name || ""}`,
          s: r?.score ? `Risk ${r.score}` : "",
          d: { open: "region:" + a.id },
        };
      }),
  );
  add(
    "Breaking",
    D.stories
      .filter(s => has(s.title))
      .slice(0, 3)
      .map(s => ({
        t: s.title,
        s: `${s.outlets.length} newsroom${s.outlets.length === 1 ? "" : "s"}`,
        d: { open: "story:" + s.id },
      })),
  );
  add(
    "Events",
    D.events
      .filter(e => has(e.title + " " + e.place))
      .sort((a, b) => b.sev - a.sev || b.time - a.time)
      .slice(0, 5)
      .map(e => ({ t: e.title, s: when(e), d: { open: "event:" + e.id } })),
  );
  add(
    "Quiet spots",
    D.quiet
      .filter(x => has(x.name))
      .slice(0, 3)
      .map(x => ({ t: x.name, s: "gone quiet", d: { open: "quiet:" + x.id } })),
  );
  add("Sites and waterways", [
    ...D.plants
      .filter(p => has(p.name))
      .slice(0, 3)
      .map(p => ({ t: p.name + " nuclear plant", s: ctry.get(p.cc)?.name, d: { open: "plant:" + p.id } })),
    ...D.chokes.filter(c => has(c.name)).map(c => ({ t: c.name, s: "waterway", d: { open: "choke:" + c.name } })),
  ]);
  add(
    "Odds",
    D.markets
      .filter(m => has(m.title))
      .slice(0, 3)
      .map(m => ({ t: m.title, s: pct(m.p), d: { goto: "feed:odds", q } })),
  );
  add(
    "Towns",
    towns.slice(0, 4).map(t => ({ t: `${t.name}, ${ctry.get(t.cc).name}`, d: { fly: `${t.lon},${t.lat},7` } })),
  );
  add(
    "Do",
    COMMANDS()
      .filter(c => has(c.t))
      .slice(0, 5),
  );
  return out;
}
function draw() {
  const box = $("#hits");
  const groups = find($("#q").value);
  items = groups.flatMap(g => g[1]);
  cur = Math.min(cur, Math.max(0, items.length - 1));
  let i = -1;
  render(
    box,
    items.length
      ? html`${groups.map(
          ([g, l]) =>
            html`<div role="group" aria-label="${g}">
              <b>${g}</b>${l.map(x => {
                i++;
                return html`<div role="option" id="hit-${i}" data-hit="${i}" aria-selected="${i === cur}">
                  <span>${x.t}</span><small>${x.s || ""}</small>
                </div>`;
              })}
            </div>`,
        )}`
      : html`<p class="empty">Nothing found. Try a country, a city, or an event.</p>`,
  );
  $("#q").setAttribute("aria-activedescendant", items.length ? "hit-" + cur : "");
  box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
}
const show = on => {
  $("#hits").hidden = !on;
  $("#q").setAttribute("aria-expanded", on);
  document.body.classList.toggle("searching", on);
};
export const focusSearch = () => $("#q").focus();
export function initSearch(run) {
  act = i => {
    const x = items[i];
    if (!x) return;
    show(false);
    $("#q").value = "";
    $("#q").blur();
    run(x.d);
  };
  const q = $("#q");
  q.onfocus = () => {
    cur = 0;
    draw();
    show(true);
  };
  q.oninput = () => {
    cur = 0;
    draw();
    show(true);
  };
  q.onblur = () => setTimeout(() => show(false), 150);
  q.onkeydown = e => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && items.length) {
      e.preventDefault();
      cur = (cur + d + items.length) % items.length;
      draw();
    } else if (e.key === "Enter") {
      e.preventDefault();
      act(cur);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      q.value = "";
      q.blur();
      show(false);
    }
  };
  $("#hits").onpointerdown = e => {
    const h = e.target.closest("[data-hit]");
    if (h) {
      e.preventDefault();
      act(+h.dataset.hit);
    }
  };
}
