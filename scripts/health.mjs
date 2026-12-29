// Builds site/data/health.json: public health emergencies declared by the US health department. Browsers aren't allowed to read that page directly.
import { get, publish, direct } from "./lib.mjs";

const SITE = "https://www.aspr.gov", PAGE = SITE + "/about/law-policy-strategy/emergency-declarations/declarations-public-health-emergency/list-phe-declarations";
const plain = s => s.replace(/<[^>]+>/g, " ").replace(/&(?:nbsp|#160);/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;|&apos;/g, "'").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();

/** Rows of the page's table: title with a link, type of disaster, states, date signed. */
export function parse(page) {
  const list = [];
  for (const [, row] of page.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const td = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]); if (td.length < 4) continue;
    const t = Date.parse(plain(td.at(-1)) + " UTC"), link = /href="([^"#]+)"/i.exec(td[0])?.[1] || "", url = link.startsWith("/") ? SITE + link : link; if (!Number.isFinite(t)) continue;
    list.push({ title: plain(td[1]).slice(0, 90) || plain(td[0]).slice(0, 90), states: plain(td[2]).split(/\s*[,;]\s*|\s+and\s+/).map(s => s.slice(0, 40)).filter(Boolean).slice(0, 60), signed: new Date(t).toISOString().slice(0, 10), url: url.startsWith(SITE + "/") ? url.slice(0, 300) : PAGE });
  }
  // A renewal repeats an earlier row. Only the newest one for the same event and states matters.
  const seen = new Set(); return list.sort((a, b) => b.signed.localeCompare(a.signed)).filter(x => { const k = x.title + x.states.join(); return !seen.has(k) && seen.add(k); }).slice(0, 60);
}
export function check(d) { if (!Array.isArray(d?.list) || d.list.length < 3 || !d.list.every(x => x.title && x.states.length && /^\d{4}-\d\d-\d\d$/.test(x.signed) && x.url.startsWith(SITE + "/"))) throw new Error("the health emergency list doesn't look right"); return d; }

if (direct(import.meta.url)) {
  const d = await publish("health.json", async () => ({ list: parse(await get(PAGE, { hosts: ["www.aspr.gov", "aspr.gov", "aspr.hhs.gov"], max: 10e6 })) }), check);
  if (d) console.log(`Public health emergencies: ${d.list.length}, newest signed ${d.list[0].signed} for ${d.list[0].states.join(", ")}.`);
}
