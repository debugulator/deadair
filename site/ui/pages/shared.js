// Building blocks for the pages in the details panel.
import { D, emit } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { km } from "../../core/geo.js";
import { end } from "../../intel/analysis.js";
import { searchPosts } from "../../feeds/social.js";
import { ext, quietRow } from "../parts.js";

const extra = new Map();
export const openParts = new Set([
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
/** Fetch something once per item, then redraw. */
export function lazy(key, run) {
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
      emit("details");
    });
  return y;
}
export const part = (key, name, body, note = "") =>
  body
    ? html`<details data-part="${key}" ${openParts.has(key) ? "open" : ""}>
        <summary>${name}${note ? html`<small>${note}</small>` : ""}</summary>
        <div>${body}</div>
      </details>`
    : "";
export const posts = q =>
  part(
    "posts",
    "What people are posting",
    openParts.has("posts")
      ? (() => {
          const x = lazy("posts:" + q, async () => {
            const by = new Set();
            return (await searchPosts(q, 30))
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
export const nearNet = o => {
  const drop = D.quiet.filter(q => !q.known && (q.cc === o.cc || km(q, o) < 400));
  const n = [...D.regions, ...D.pops].filter(r => km(o, r) < 500);
  const down = n.filter(r => r.state === "down").length;
  return part(
    "net",
    "Internet nearby",
    html`${drop.length ? drop.map(quietRow) : html`<p class="meta">No unusual drop detected.</p>`}${n.length ? html`<p class="meta">${n.length - down} of ${plural(n.length, "network location")} within 500 km ${n.length - down === 1 ? "is" : "are"} up.</p>` : ""}`,
  );
};
export const scores = (r, ref) =>
  html`<div class="parts">
      ${r.parts.map(
        p =>
          html`<div>
            <span>${p.name}</span><b>${p.pts} of ${p.max}</b
            ><span class="meter"><i style="width:${(p.pts / p.max) * 100}%"></i></span
            ><small>${p.why.map(end).join(" ")}</small>
          </div>`,
      )}
    </div>
    <button class="link" data-do="how" data-val="${ref}">See how this adds up</button>`;
export const date = d =>
  new Date(d + "T12:00Z").toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const month = t => new Date(t).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
