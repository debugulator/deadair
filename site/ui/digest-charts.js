// The digest's two small charts, drawn as plain SVG and HTML. Every number in them is also written out.
import { html } from "../core/html.js";
import { LEVELS } from "../intel/analysis.js";

/** Push labels apart until none overlap, moving each as little as possible. */
export function spread(at, gap) {
  const y = [...at];
  const order = y.map((_, i) => i).sort((a, b) => y[a] - y[b]);
  for (let n = 0; n < 200; n++) {
    let calm = true;
    for (let k = 1; k < order.length; k++) {
      const [a, b] = [order[k - 1], order[k]];
      const d = gap - (y[b] - y[a]);
      if (d > 0.01) {
        y[a] -= d / 2;
        y[b] += d / 2;
        calm = false;
      }
    }
    if (calm) break;
  }
  return y;
}
/** Yesterday's rating on the left, today's on the right, one line per country. */
export function slopes(ratings) {
  const l = ratings.map(r => ({
    name: r.name,
    now: r.score,
    was: Math.min(100, Math.max(0, r.score - r.change)),
    big: Math.abs(r.change) >= 5,
  }));
  const all = l.flatMap(r => [r.now, r.was]);
  const hi = Math.max(...all);
  const lo = Math.min(...all);
  const h = Math.max(140, Math.min(420, l.length * 46));
  const y = v => 40 + ((hi - v) / Math.max(1, hi - lo)) * h;
  const left = spread([...new Set(l.map(r => r.was))].map(y), 19);
  const was = new Map([...new Set(l.map(r => r.was))].map((v, i) => [v, left[i]]));
  const right = spread(
    l.map(r => y(r.now)),
    21,
  );
  const ys = [...left, ...right];
  const up = Math.min(0, Math.min(...ys) - 34);
  const label = `Risk ratings yesterday and today: ${l.map(r => `${r.name} from ${r.was} to ${r.now}`).join(", ")}`;
  return html`<svg class="slopes" role="img" aria-label="${label}" viewBox="0 ${up} 400 ${Math.max(...ys) + 14 - up}">
    <text x="58" y="${up + 14}" class="mid">Yesterday</text>
    <text x="222" y="${up + 14}" class="mid">Today</text>
    ${l.map((r, i) => {
      const kind = r.big ? (r.now > r.was ? "up" : "down") : "flat";
      return html`<g class="${kind}">
        <path d="M58 ${y(r.was).toFixed(1)}L222 ${y(r.now).toFixed(1)}" />
        <circle cx="58" cy="${y(r.was).toFixed(1)}" r="4" />
        <circle cx="222" cy="${y(r.now).toFixed(1)}" r="4" />
        <text x="236" y="${(right[i] + 5).toFixed(1)}">${r.name} ${r.now}</text>
      </g>`;
    })}
    ${[...was].map(([v, at]) => html`<text x="46" y="${(at + 5).toFixed(1)}" class="end">${v}</text>`)}
  </svg>`;
}
/** Ratings as dots along the 0 to 100 scale, with the levels marked. */
export function scale(ratings) {
  const marks = [0, ...[...LEVELS].reverse().map(l => l.min), 100];
  const color = ["#2c3a57", ...[...LEVELS].reverse().map(l => l.color)];
  return html`<div class="scale" role="img" aria-label="${ratings.map(r => `${r.name} ${r.score}`).join(", ")}">
    ${marks.slice(0, -1).map((m, i) => html`<i style="left:${m}%;width:calc(${marks[i + 1] - m}% - 2px);background:${color[i]}"></i>`)}
    ${[...ratings].reverse().map(r => html`<b style="left:${r.score}%;background:${r.level.color}"></b>`)}
  </div>`;
}
