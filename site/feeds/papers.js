// Local newsrooms, read straight from their own sites. They cover places that the big international ones rarely mention.
import { PAPERS, WORLDLY } from "../config.js";
import { getJSON, utc } from "./http.js";
import { cut, report, foreign } from "../core/text.js";

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" }; // prettier-ignore
/** A title as plain text. Sites send it as HTML, with codes such as &#8217; for an apostrophe. */
export const words = s =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]{2,6}));/gi, (all, hex, dec, name) => {
      const n = hex ? parseInt(hex, 16) : +dec;
      return name ? NAMED[name.toLowerCase()] || all : n > 31 && n < 0x110000 ? String.fromCodePoint(n) : "";
    })
    .replace(/\s+/g, " ")
    .trim();

/** Headlines from one newsroom. home is the country it reports from, and local means that a headline naming no place is about there. */
export function parsePaper(list, at, now = Date.now()) {
  const [, home, outlet] = PAPERS[at].match(/^(\w\w) (.+)$/);
  const host = at.split("/")[0].replace(/^www\./, "");
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (typeof p?.title?.rendered !== "string" || typeof p.date_gmt !== "string" || !URL.canParse(p.link)) continue;
    const url = new URL(p.link);
    const time = utc(p.date_gmt);
    if (url.protocol !== "https:" || !("." + url.hostname).endsWith("." + host)) continue;
    if (time > now + 3e5 || now - time > 7 * 864e5) continue;
    const text = cut(words(p.title.rendered), 280);
    if (text.length < 15 || foreign(text)) continue;
    out.push(report({ text, url: url.href, outlet, time: Math.min(time, now), live: true, home, local: !WORLDLY.includes(at) })); // prettier-ignore
  }
  return out;
}
/** Read every local newsroom, a few at a time, handing over each one's headlines as they arrive. */
export async function papers(onItems) {
  const left = Object.keys(PAPERS);
  const all = left.length;
  let good = 0;
  const reader = async () => {
    for (let at; (at = left.shift());)
      try {
        const list = parsePaper(
          await getJSON(`https://${at}/wp-json/wp/v2/posts?per_page=20&_fields=date_gmt,link,title`, 15000),
          at,
        );
        good++;
        if (list.length) onItems(list);
      } catch (e) {
        console.debug(at, e); // one small site being down isn't worth reporting
      }
  };
  await Promise.all(Array.from({ length: 8 }, reader));
  if (good < all / 2) throw new Error(`only ${good} of ${all} answered`);
}
