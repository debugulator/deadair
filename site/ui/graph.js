// The link diagram: who is acting against whom. Laid out by simple forces, always the same way for the same data.
import { html } from "../core/html.js";
import { actor } from "../intel/relations.js";
import { LINKS } from "./map-style.js";

export function graph(links, picked) {
  const ids = [...new Set(links.flatMap(l => [l.from, l.to]))];
  const W = 372;
  const H = Math.min(560, 150 + ids.length * 20);
  const n = ids.length;
  if (!n) return "";
  const nodes = ids.map((id, i) => ({
    id,
    a: actor(id),
    deg: links.reduce((s, l) => s + (l.from === id || l.to === id ? l.n : 0), 0),
    x: W / 2 + Math.cos(i * 2.4) * (30 + i * 7),
    y: H / 2 + Math.sin(i * 2.4) * (30 + i * 7),
  }));
  const by = Object.fromEntries(nodes.map(x => [x.id, x]));
  for (let k = 0; k < 320; k++) {
    const heat = 1 - k / 320;
    for (const p of nodes) {
      p.fx = (W / 2 - p.x) * 0.012;
      p.fy = (H / 2 - p.y) * 0.016;
      for (const q of nodes)
        if (p !== q) {
          const dx = p.x - q.x || 0.1;
          const dy = (p.y - q.y) * 1.35 || 0.1;
          const d = Math.hypot(dx, dy);
          const f = 1500 / (d * d);
          p.fx += (dx / d) * f;
          p.fy += (dy / d) * f;
        }
    }
    for (const l of links) {
      const a = by[l.from];
      const b = by[l.to];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const f = (d - 74) * 0.035;
      a.fx += (dx / d) * f;
      a.fy += (dy / d) * f;
      b.fx -= (dx / d) * f;
      b.fy -= (dy / d) * f;
    }
    for (const p of nodes) {
      p.x = Math.max(34, Math.min(W - 34, p.x + Math.max(-9, Math.min(9, p.fx * 3)) * heat));
      p.y = Math.max(16, Math.min(H - 24, p.y + Math.max(-9, Math.min(9, p.fy * 3)) * heat));
    }
  }
  // Stretch the finished shape to fill the frame.
  const box = k => [Math.min(...nodes.map(p => p[k])), Math.max(...nodes.map(p => p[k]))];
  const [x0, x1] = box("x");
  const [y0, y1] = box("y");
  for (const p of nodes) {
    p.x = 46 + (x1 > x0 ? (p.x - x0) / (x1 - x0) : 0.5) * (W - 92);
    p.y = 18 + (y1 > y0 ? (p.y - y0) / (y1 - y0) : 0.5) * (H - 52);
  }
  const r = p => 5 + Math.min(9, Math.sqrt(p.deg) * 1.7);
  const short = s =>
    s.length > 17
      ? s
          .replace("Democratic Republic of the Congo", "DR Congo")
          .replace("United States", "US")
          .replace("Rapid Support Forces", "RSF")
          .slice(0, 17)
      : s;
  return html`<svg
    class="graph"
    viewBox="0 0 ${W} ${H}"
    role="img"
    aria-label="Diagram of ${links.length} links between ${n} governments and groups. The same links are listed below."
  >
    <defs>
      ${Object.entries(LINKS).map(([k, [c]]) => html`<marker id="m-${k}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 8 4 0 8 2 4z" fill="${c}" /></marker>`)}
    </defs>
    ${links.map(l => {
      const a = by[l.from];
      const b = by[l.to];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const g = r(b) + 3;
      const off = links.some(o => o.from === l.to && o.to === l.from) ? 11 : 0;
      const mx = (a.x + b.x) / 2 - (dy / d) * off;
      const my = (a.y + b.y) / 2 + (dx / d) * off;
      const ex = b.x - mx;
      const ey = b.y - my;
      const ed = Math.hypot(ex, ey) || 1;
      return html`<path
        class="ge${picked && picked !== l.id ? " dim" : ""}"
        data-open="link:${l.id}"
        d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${(b.x - (ex / ed) * g).toFixed(1)} ${(b.y - (ey / ed) * g).toFixed(1)}"
        stroke="${LINKS[l.type][0]}"
        stroke-width="${Math.min(5, 1 + l.n * 0.4).toFixed(1)}"
        ${l.type === "clash" || l.type === "incident" ? "" : html` marker-end="url(#m-${l.type})"`}
      />`;
    })}
    ${nodes.map(p => html`<g class="gn${p.a.group ? " grp" : ""}" data-open="${p.a.group ? p.id : "country:" + p.a.cc}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r(p).toFixed(1)}" /><text x="${p.x.toFixed(1)}" y="${(p.y + r(p) + 12).toFixed(1)}">${short(p.a.name)}</text></g>`)}
  </svg>`;
}
