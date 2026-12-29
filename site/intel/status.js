// Compares what we can measure with what providers say about themselves, and points out where the two don't match.
import { DAY } from "../core/time.js";
/** What a provider's own status page says about one of its regions, next to what this browser found. */
export function compare(row, official) {
  const o = official?.[row.provider];
  const who = row.net;
  if (!o) return null;
  if (!o.readable)
    return {
      kind: "unchecked",
      text: o.failed
        ? `${who}'s status page can't be reached right now, so this isn't cross-checked.`
        : `${who}'s status page can't be read by a web page, so this isn't cross-checked.`,
      url: o.url,
    };
  const said = o.regions[row.code];
  const down = row.state === "down";
  if (row.state === "unknown") return null;
  if (down && said)
    return { kind: "agree", text: `${who} confirms a problem here: ${said.text}`, url: said.url, since: said.since };
  if (down)
    return row.known
      ? { kind: "agree", text: `${who}'s status page no longer lists this.`, url: o.url }
      : {
          kind: "clash",
          text: `${who} reports no problem here, but it isn't answering you. It could be your connection, or something they haven't posted yet.`,
          url: o.url,
        };
  if (said?.major)
    return {
      kind: "clash",
      text: `${who} still lists a disruption here, but it's answering you. One service answering doesn't mean everything there works.`,
      url: said.url,
      since: said.since,
      detail: said.text,
    };
  return said
    ? { kind: "note", text: `${who} lists a smaller problem here: ${said.text}`, url: said.url, since: said.since }
    : { kind: "agree", text: `${who} reports no problem here either.`, url: o.url };
}
/** Everywhere the two disagree, worst first. */
export function clashes({ regions = [], pops = [], drops = [], official = {} }, name = cc => cc, now = Date.now()) {
  const out = [];
  for (const r of regions) {
    const c = compare(r, official);
    if (c?.kind === "clash")
      out.push({
        id: "node:" + r.id,
        title: `${r.net}, ${r.name}`,
        ...c,
        old: !!c.since && now - c.since > 14 * DAY,
        weight: r.state === "down" ? 3 : 1,
      });
  }
  // A country losing a good part of its internet while every Cloudflare site there reports normal service.
  const seen = new Set();
  for (const d of drops) {
    if (!d.whole || d.weak || d.drop < 0.25 || seen.has(d.cc)) continue;
    seen.add(d.cc);
    const here = pops.filter(p => p.cc === d.cc);
    if (!here.length || here.some(p => p.state !== "ok")) continue;
    out.push({
      id: "country:" + d.cc,
      title: name(d.cc),
      kind: "clash",
      text: `Outage trackers say ${d.says}, while Cloudflare reports normal service at ${here.length === 1 ? "its site" : `all ${here.length} of its sites`} there. Its site can be fine while people can't reach it.`,
      url: d.url,
      since: d.since,
      weight: 2,
    });
  }
  for (const p of pops)
    if (p.state === "down" && !p.posted && now - p.since > 6 * 36e5 && now - p.since < 3 * DAY)
      out.push({
        id: "node:" + p.id,
        title: `Cloudflare, ${p.name}`,
        kind: "clash",
        text: "Cloudflare marks this site as offline, but hasn't posted an incident or maintenance notice explaining it.",
        url: "https://www.cloudflarestatus.com",
        since: p.since,
        weight: 1,
      });
  return out.sort((a, b) => !!a.old - !!b.old || b.weight - a.weight || (b.since || 0) - (a.since || 0));
}
