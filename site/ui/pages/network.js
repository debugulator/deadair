// A place that has gone quiet online, or one network site.
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, when } from "../../core/time.js";
import { compare } from "../../intel/status.js";
import { ext } from "../parts.js";
import { posts } from "./shared.js";

export function quietPage(id) {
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
                      Nothing on this map explains it yet. It could be a power cut, a cable fault, a government shutdown
                      or a glitch in the data.
                    </p>`
              }`
      }${posts(q.name.split(",")[0] + " internet")}`,
  };
}
export function nodePage(id) {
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
}
