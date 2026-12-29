// The News section: breaking stories, headlines, events and odds.
import { CATS, SEV, OUTLETS } from "../../config.js";
import { S, D, waiting, dead } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { ctry, norm } from "../../core/geo.js";
import { shown } from "../filters.js";
import { ext, seg, eventRow, market, empty, storyRow } from "../parts.js";
import { local } from "./shared.js";

export function feed() {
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
