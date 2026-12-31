// One breaking story, or one event on the map.
import { CATS, SEV } from "../../config.js";
import { D } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, when, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { standing } from "../../intel/stories.js";
import { ext, report, incident } from "../parts.js";
import { part, posts, nearNet } from "./shared.js";

export function storyPage(id) {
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
              Newsrooms often repeat each other or the same agency, so this isn't a count of independent confirmations.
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
}
export function eventPage(id) {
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
      heat: "heat wave",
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
              Severity comes from the type of event, deaths and how far it spread. The number of sources only shows how
              well supported it is, and sources can repeat each other.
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
}
