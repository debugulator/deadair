// The Network section.
import { S, D, waiting, dead } from "../../core/state.js";
import { html } from "../../core/html.js";
import { ago, plural } from "../../core/time.js";
import { ctry } from "../../core/geo.js";
import { clashes } from "../../intel/status.js";
import { ext, seg, quietRow, empty, clashRow } from "../parts.js";
import { local, own } from "./shared.js";

export function network() {
  const tab = S.tabs.network;
  const bar = html`<div class="bar">
    ${seg(
      "tabs.network",
      tab,
      [
        ["quiet", "Quiet spots"],
        ["services", "Services and checks"],
      ],
      "Show",
    )}
  </div>`;
  const odd = clashes(D, cc => ctry.get(cc)?.name || cc);
  const fresh = odd.filter(c => !c.old);
  const old = odd.filter(c => c.old);
  const mismatch = odd.length
    ? html`<h3 class="sub">Status pages that don't match</h3>
        <p class="meta">Where a provider's own status page disagrees with what we can measure.</p>
        ${fresh.map(clashRow)}${
          old.length
            ? html`<details class="plain">
                <summary>${plural(old.length, "long-running mismatch", "long-running mismatches")}</summary>
                ${old.map(clashRow)}
              </details>`
            : ""
        }`
    : "";
  if (tab === "quiet")
    return html`${bar}${fresh.length ? mismatch : ""}${fresh.length ? html`<h3 class="sub">Quiet spots</h3>` : ""}
      <p class="meta">
        Places where the internet suddenly dropped. Most turn out to be ordinary faults. A few are the first sign of
        something bigger.
      </p>
      ${D.offline ? empty("Your own connection looks unreliable, so cloud checks are paused.") : ""}${D.quiet.length ? D.quiet.map(quietRow) : empty(waiting("ioda", "cloudflare", "clouds") ? "Listening." : dead("ioda", "cloudflare") ? "The outage feeds can't be reached, so quiet spots can't be detected right now." : "No unusual silence anywhere right now.")}`;
  const by = {};
  D.regions.forEach(r => (by[r.net] ??= []).push(r));
  const cf = D.pops;
  const up = cf.filter(p => p.state !== "down").length;
  const lvl = { minor: "bad", major: "bad", critical: "bad", unknown: "off" };
  const sp = D.space;
  const m = sp && Math.max(sp.radio, sp.radiation, sp.geomagnetic);
  return html`${bar}
    <h3 class="sub">Check any site</h3>
    <p class="meta">Tries it from 30 countries and shows the answers on the map.</p>
    <form class="check" id="check">
      <input
        type="text"
        id="host"
        value="${local.host || ""}"
        data-local="host"
        placeholder="example.com"
        aria-label="Web address to check"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        maxlength="253"
      /><button class="btn solid" ${D.checking ? "disabled" : ""}>${D.checking ? "Checking" : "Check"}</button>
    </form>
    <div aria-live="polite">${D.checkMsg ? html`<p class="meta">${D.checkMsg}</p>` : ""}</div>
    ${D.check ? html`<button class="link" data-do="clearcheck">Clear from map</button>` : ""} ${mismatch}
    <h3 class="sub">Global networks</h3>
    <table class="tbl">
      ${
        cf.length
          ? html`<tr>
              <td>Cloudflare</td>
              <td>${up} of ${cf.length} locations online</td>
            </tr>`
          : ""
      }${Object.entries(by).map(([n, r]) => {
        const ok = r.filter(x => x.state !== "down" && x.state !== "unknown").length;
        return html`<tr>
          <td>${n}<small>${own(r[0].provider, n)}</small></td>
          <td class="${ok < r.length ? "bad" : ""}">${ok} of ${r.length} regions answering you</td>
        </tr>`;
      })}${
        !cf.length && !D.regions.length
          ? html`<tr>
              <td>Checking networks.</td>
              <td></td>
            </tr>`
          : ""
      }
    </table>
    <h3 class="sub">Internet services</h3>
    <table class="tbl">
      ${
        D.services.length
          ? D.services.map(
              s =>
                html`<tr>
                  <td>
                    ${ext(s.url, s.name)}${(s.open || []).map(i => html`<small>${ext(i.url, i.text)}, since ${ago(i.since)}</small>`)}${s.planned ? html`<small>${plural(s.planned, "planned maintenance job")} under way</small>` : ""}
                  </td>
                  <td class="${lvl[s.level] ?? ""}">${s.words}</td>
                </tr>`,
            )
          : html`<tr>
              <td>Loading.</td>
              <td></td>
            </tr>`
      }
    </table>
    ${
      D.infocon
        ? html`<h3 class="sub">Internet attack level</h3>
            <p class="meta">
              ${{ green: "Green. Nothing unusual.", yellow: "Yellow. A significant new threat is being tracked.", orange: "Orange. A major disruption is close or under way.", red: "Red. Parts of the internet are failing." }[D.infocon]}
              From the ${ext("https://isc.sans.edu", "SANS Internet Storm Center")}.
            </p>`
        : ""
    }
    ${
      sp
        ? html`<h3 class="sub">Space weather</h3>
            <p class="meta">
              ${m ? `Active: radio blackout R${sp.radio}, radiation storm S${sp.radiation}, geomagnetic storm G${sp.geomagnetic}. Scales run from 0 to 5.` : "Quiet. No solar storms affecting radio, satellites or power grids."}
            </p>`
        : ""
    }`;
}
