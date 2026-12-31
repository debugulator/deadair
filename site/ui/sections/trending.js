// News › Trending: what people are sharing, reading and posting about. It shows attention, not facts, so nothing here affects a rating.
import { D, dead, waiting } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { relevant } from "../../intel/stories.js";
import { ext, bars, empty } from "../parts.js";

/** has(...texts) says whether something matches what was typed in the filter. */
export function trending(has) {
  const sh = D.shared.filter(x => has(x.title, x.outlet) && relevant(x.title, D.stories)).slice(0, 8);
  const tr = D.trends.filter(x => has(x.name, x.about) && relevant(`${x.name}. ${x.about}`, D.stories)).slice(0, 8);
  const rising = D.rising.filter(t => has(t.title)).slice(0, 8);
  const chat = Object.entries(D.chat).filter(([t]) => has(t));
  const pz = has("Pentagon Pizza Index") && pizza(D.pizza);
  if (!sh.length && !tr.length && !rising.length && !chat.length && !pz)
    return empty(waiting("shared", "trends", "rising") ? "Reading what people are sharing." : "Nothing matches.");
  return html`<p class="meta">
      What people are paying attention to. Being popular doesn't make something true, so none of it affects a rating.
      Links and topics that have nothing to do with danger or a current story are left out.
    </p>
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
            <p class="meta">Descriptions are written by Bluesky.</p>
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
    }
    ${
      rising.length
        ? html`<h3 class="sub">What people are suddenly reading</h3>
            <p class="meta">Wikipedia pages read far more than a week ago.</p>
            <table class="tbl">
              ${rising.map(
                t =>
                  html`<tr>
                    <td>
                      ${ext("https://en.wikipedia.org/wiki/" + encodeURIComponent(t.title.replace(/ /g, "_")), t.title)}
                    </td>
                    <td>${t.times ? Math.round(t.times) + " times usual" : "new in the top 1,000"}</td>
                  </tr>`,
              )}
            </table>`
        : ""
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
    }
    ${pz || ""}`;
}
function pizza(pz) {
  return html`<h3 class="sub">Pentagon Pizza Index</h3>
    ${
      pz
        ? html`<p class="pz">
              <strong>${["Ovens cold", "Warming up", "Extra large"][pz.level]}</strong>
              ${pz.today ? plural(pz.today, "post") : "No posts"} in 24 hours. A normal day has about
              ${pz.usual < 1.5 ? "one" : Math.round(pz.usual)}.
            </p>
            ${bars(
              pz.perDay.map((n, i) => ({
                n,
                name: i === 13 ? "Now" : i === 0 ? "13d ago" : "",
                long: i === 13 ? "Last 24 hours" : `${13 - i} days ago`,
              })),
              "Posts about Pentagon pizza per day",
            )}
            <p class="meta">
              Legend says pizza orders near the Pentagon jump before a crisis. The sites that tracked the shops have
              shut down, so this counts Bluesky posts about it. It follows the news as much as it predicts it.
            </p>`
        : html`<p class="meta">
            ${dead("pizza") ? "Pizza intelligence can't be reached right now." : "Counting pizzas."}
          </p>`
    }`;
}
