// "How ratings work": one real rating added up step by step, then the full rules. All numbers come from intel/rules.js, so this page can't drift from the code.
import { D } from "../core/state.js";
import { html } from "../core/html.js";
import { plural } from "../core/time.js";
import { ctry } from "../core/geo.js";
import { end, LEVELS } from "../intel/analysis.js";
import { MAX, RULES, LABEL, deathPoints, tollPoints, fade } from "../intel/rules.js";
import { SIGNS } from "../intel/home.js";
import { MATCH } from "../intel/blueprint.js";

const ONE = { country: cc => D.ratings.find(r => r.cc === cc), region: id => D.regional.find(r => r.id === id) };
const pts = n => (n < 0.05 ? "under 0.1" : Math.abs(n - Math.round(n)) >= 0.05 ? n.toFixed(1) : String(Math.round(n)));
const pc = n => Math.round(n * 100) + "%";
/** The rating to explain, as {ref, r, name}. Falls back to the highest rated country. */
export function subject(ref) {
  const [kind, id] = String(ref || "").split(/:(.*)/s);
  const r = Object.hasOwn(ONE, kind) && ONE[kind](id);
  if (r) return { ref, r, region: kind === "region" };
  if (Object.hasOwn(ONE, kind) && (kind === "region" || ctry.has(id)))
    return { ref, r: null, region: kind === "region", name: kind === "country" ? ctry.get(id).name : "" };
  return D.ratings[0] ? { ref: "country:" + D.ratings[0].cc, r: D.ratings[0], region: false } : null;
}

/** One rating as a running total: each bar starts where the one above it stopped. */
export function example(ref) {
  const x = subject(ref);
  if (!x) return html`<p class="empty">Ratings are still loading.</p>`;
  if (!x.r)
    return html`<p class="empty">
      ${x.name || "This region"} has no points right now, because nothing in the feeds adds any. That isn't proof that
      it's safe.
    </p>`;
  const { r } = x;
  let at = 0;
  const rows = [...r.parts]
    .sort((a, b) => b.pts - a.pts)
    .map(p => {
      const from = at;
      const few = p.items.slice(0, 4);
      const rest = p.items.slice(4);
      const over = p.raw > p.max + 0.5;
      at = Math.min(100, at + p.pts);
      return html`<li>
        <span>${p.name}</span><b>+${p.pts}</b><i class="ft"><i style="left:${from}%;width:${at - from}%"></i></i>
        <ul>
          ${few.map(i => html`<li><span>${end(i.why)}</span><b>${pts(i.pts)}</b></li>`)}${rest.length ? html`<li><span>${plural(rest.length, "other")}</span><b>${pts(rest.reduce((n, i) => n + i.pts, 0))}</b></li>` : ""}
        </ul>
        ${over ? html`<small>That's ${pts(p.raw)} in all, but this part stops at ${p.max}.</small>` : ""}
      </li>`;
    });
  const next = [...LEVELS].reverse().find(l => l.min > r.score);
  const sum = r.parts.reduce((n, p) => n + p.pts, 0);
  return html`<div class="fall" style="--c:${r.level.color}">
    <div class="ax" aria-hidden="true">
      ${[...LEVELS].reverse().map(l => html`<span style="left:${l.min}%"><b>${l.min}</b>${l.name}</span>`)}
    </div>
    <ol>
      ${rows}
      <li class="sum">
        <span>${r.name}: ${r.level.name.toLowerCase()}</span><b>${r.score}</b
        ><i class="ft"><i style="left:0;width:${r.score}%"></i></i>
      </li>
    </ol>
    <p class="meta">
      ${sum > 100 ? "The parts add up to more than 100, which is the most a rating can be. " : ""}${next ? `${next.name} starts at ${next.min}, so ${next.min - r.score === 1 ? "1 more point" : `${next.min - r.score} more points`} would reach it.` : "Severe is the highest level."}
    </p>
  </div>`;
}
/** Everything that can be picked as the example: rated countries, and rated regions once their data is loaded. */
export function picker(ref) {
  const x = subject(ref);
  const opt = (v, r) =>
    html`<option value="${v}" ${v === x?.ref ? "selected" : ""}>
      ${r.name}${r.id ? `, ${ctry.get(r.cc)?.name || ""}` : ""}: ${r.score}
    </option>`;
  const some = D.regional.slice(0, 60);
  const mine = x?.region && x.r && !some.includes(x.r) ? [x.r, ...some] : some;
  return html`<label class="pick"
      ><span>Show me</span
      ><select data-local="how">
        ${x && !x.r ? html`<option value="${x.ref}" selected>${x.name || "This region"}: 0</option>` : ""}
        <optgroup label="Countries">${D.ratings.map(r => opt("country:" + r.cc, r))}</optgroup>
        ${mine.length ? html`<optgroup label="States and provinces">${mine.map(r => opt("region:" + r.id, r))}</optgroup>` : ""}
      </select></label
    >${mine.length ? "" : html`<button class="link" data-do="how-regions">Include states and provinces</button>`}`;
}

const table = rows =>
  html`<table class="tbl">
    ${rows.map(
      ([a, b]) =>
        html`<tr>
          <td>${a}</td>
          <td>${b}</td>
        </tr>`,
    )}
  </table>`;
const R = RULES;
const part = (k, body) =>
  html`<details>
    <summary>${LABEL[k]}<small>up to ${MAX[k]}</small></summary>
    <div>${body}</div>
  </details>`;
const kinds = (...k) => k.map(x => [R.kinds[x].name, R.kinds[x].base]);
const toll = [
  ["Plus, for 10 deaths", "+" + pts(deathPoints(10))],
  ["Plus, for 100 deaths", "+" + pts(deathPoints(100))],
  ["If it spans several cities or regions", `×${R.wide}`],
];

const RULEBOOK = html` ${part(
  "conflict",
  html`${table([["Deadliest wars, with 10,000 or more deaths this year or last", R.war[1]], ["Other wars, with 1,000 or more", R.war[2]], ...kinds("foreign", "seize", "strike", "armed", "tension"), ...toll])}
    <p>
      The first two lines are for a war as a whole. The rest are for single events. A first attack by another country
      adds the most, because it can mean a new war. Later ones, and ones in a war already counted above, get the same
      points as any other strike.
    </p>
    <p>
      For a state or province, the first two lines are replaced by deaths recorded there over the past year:
      ${pts(tollPoints(100))} points at 100 deaths and ${pts(tollPoints(1000))} at 1,000 or more.
    </p>`,
)}
${part(
  "disaster",
  html`<p><b>Listed by an agency</b></p>
    ${table([
      ["Severe event, such as a red alert or an earthquake of magnitude 7", R.event[3]],
      ["Serious event, such as an orange alert", R.event[2]],
      ["Serious drought", R.drought],
      ["Event at a lower alert level", R.event[1]],
      ["Small wildfire", R.fire],
      ["State of emergency in force, for that state or province", R.declared.state],
      ["The same, for the whole country", `${R.declared.nation} each, up to ${R.declared.most}`],
      ["Local emergency, for its state or province", R.declared.local],
      ["Tornado, flash flood, tsunami, evacuation or red-level warning", R.warning[3]],
      ["Other official warning at the two highest levels", R.warning[2]],
    ])}
    <p><b>Only in the news</b></p>
    ${table([...kinds("blast", "emergency", "crash", "natural"), ...toll])}
    <p>
      Earthquakes below magnitude ${R.quake} don't count unless an agency rates them serious. States of emergency are
      only tracked in the US and Canada, count for as long as they last, and are weighed by how many sites back them up.
      Both countries split one storm into many warnings, so repeats add a quarter each, up to double.
    </p>`,
)}
${part(
  "internet",
  html`${table([
      ["More than half of a place's networks or routes gone", 2 * R.internet],
      ["A smaller but clear drop", R.internet],
      ["A cloud region not answering", R.internet],
      ["A Cloudflare site offline", pts(0.6 * R.internet)],
      ["A weak signal", pts(0.5 * R.internet)],
    ])}
    <p>Separate signals from the same place add up. Outages known to be long-running don't count.</p>`,
)}
${part(
  "home",
  html`${table([
      ["First event showing a warning sign", R.sign.first],
      ["Each further event showing the same sign", R.sign.more],
      ["Most that one sign can add", R.sign.most],
    ])}
    <p>
      The five signs are
      ${Object.values(SIGNS)
        .map(s => s.name.toLowerCase())
        .join(", ")
        .replace(/, ([^,]+)$/, " and $1")}.
      Events count for ${R.sign.days} days, several reports of one event count once, and a nationwide internet drop
      counts as silencing. Every country starts from nothing and is judged by the same rules.
    </p>
    <p>
      The US has one extra source: ${Object.keys(MATCH).length} Project 2025 goals that fit these signs. Each counts
      like an event once it's carried out, or half if it's under way, and stays until reversed. No other country has a
      tracker like it, so the US can score higher for the same behaviour.
    </p>`,
)}
${part(
  "markets",
  html`${table([
      ["90% chance of an invasion, strike or broken ceasefire", pts(0.9 * R.market)],
      ["50% chance", pts(0.5 * R.market)],
      ["10% chance", pts(0.1 * R.market)],
    ])}
    <p>Each chance is first restated as a chance over 30 days, so short and long bets compare fairly.</p>`,
)}
${part(
  "advice",
  html`${table([
      ["Avoid all travel, or US Level 4", R.advice[4]],
      ["Avoid non-essential travel, or US Level 3", R.advice[3]],
      ["Avoid parts of the country", `${R.advice[1]} to ${R.advice[2]}`],
      ["Take care, or US Level 1 or 2", 0],
    ])}
    <p>
      The average of the US State Department, the UK Foreign Office and Global Affairs Canada. A government's list isn't
      counted once it's more than ${R.stale} days old, and none of them rates its own country.
    </p>
    <p>
      A region gets the points of any warning for its whole country, and of UK warnings that name it. If the UK only
      warns about part of a region, it gets the lower points for parts. When a government says some parts are worse but
      its list doesn't say which, it isn't counted for regions.
    </p>`,
)}
${part(
  "health",
  html`${table([
    ["Serious outbreak listed by the WHO", R.disease[2]],
    ["Other outbreak listed by the WHO", R.disease[1]],
  ])}`,
)}`;

const yes = html`<td>Yes</td>`;
const COMPARE = html`<table class="tbl vs">
  <tr>
    <th><span class="sr">Part</span></th>
    <th scope="col">Country</th>
    <th scope="col">State or province</th>
  </tr>
  <tr>
    <th scope="row">War</th>
    <td>Deaths in the whole war</td>
    <td>Deaths recorded there</td>
  </tr>
  <tr>
    <th scope="row">Events and disasters</th>
    ${yes}
    <td>If the place is known</td>
  </tr>
  <tr>
    <th scope="row">Internet drops</th>
    ${yes}
    <td>If measured there</td>
  </tr>
  <tr>
    <th scope="row">Warning signs</th>
    <td>All five</td>
    <td>Four, if reported there</td>
  </tr>
  <tr>
    <th scope="row">Travel warnings</th>
    ${yes}
    <td>If for the whole country, or if the UK names the region</td>
  </tr>
  <tr>
    <th scope="row">Odds and disease</th>
    ${yes}
    <td>No</td>
  </tr>
</table>`;

/** The whole page. The example sits in its own box so it can change without closing anything below. */
export const how = () =>
  html`<p>
      A rating is a sum. Each kind of evidence adds points, and together they make a number from 0 to 100. Here's one
      being added up right now.
    </p>
    <div id="howpick"></div>
    <div id="howeg"></div>
    <h3>How bad, and how sure</h3>
    <p>
      Those are two separate questions. <b>How bad</b> something is comes from the type of event, deaths, and how far it
      spread. <b>How sure</b> we are comes from how many sources have it.
    </p>
    <p>
      Headlines about the same event are joined together first, so fifty stories about one attack count as one attack.
    </p>
    ${table([
      ["Three or more sources", "all of its points"],
      ["Two sources", pc(R.support[1])],
      ["One source, or mostly passing on claims", pc(R.support[0])],
    ])}
    <p>
      The rating is about current danger, so an event adds all its points for the first day, ${pc(fade(2))} after two
      days, ${pc(fade(4))} after four, and none after ${R.fade.days}.
    </p>
    <h3>How the points are set</h3>
    <p>Points measure how dangerous a place is right now. They never measure how much a loss matters.</p>
    <p>Open one to see the exact points.</p>
    ${RULEBOOK}
    <h3>Countries compared with regions</h3>
    <p>
      The rules are the same, but a state or province only gets points for things known to have happened there. Many
      reports only name the country, so regional scores run low.
    </p>
    ${COMPARE}
    <p>
      Tightening a grip on power is the sign left out for regions, because it's about the whole country wherever it's
      announced.
    </p>
    <h3>What “in a day” means</h3>
    <p>
      It compares now with 24 hours ago, using only sources with a full history. Live headlines and official weather
      warnings are left out of that comparison.
    </p>
    <h3>What the number can't tell you</h3>
    <p>
      It counts what gets reported, mostly in English. Quiet crises that nobody reports score too low. Software sorts
      headlines into events, and sometimes gets one wrong or counts one event as two. It doesn't know how well a country
      can cope, and your filters don't change it.
    </p>
    <p>Don't use it to decide if somewhere is safe to visit. Use your government's travel advice.</p>`;
