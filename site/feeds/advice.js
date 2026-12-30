// Travel warnings from the UK Foreign Office. The US and Canadian ones are prepared by scripts/travel.mjs.
import { readPage } from "../core/html.js";
import { countryByName } from "../core/geo.js";
import { getJSON } from "./http.js";

/* ---------- Official travel warnings, from the UK Foreign Office ---------- */
const ADVICE = {
  avoid_all_travel_to_whole_country: [4, "Avoid all travel"],
  avoid_all_but_essential_travel_to_whole_country: [3, "Avoid all but essential travel"],
  avoid_all_travel_to_parts: [2, "Avoid all travel to parts of the country"],
  avoid_all_but_essential_travel_to_parts: [1, "Avoid all but essential travel to parts of the country"],
};
const GOV = "https://www.gov.uk/api/content/foreign-travel-advice";
const SLUG = {
  "democratic-republic-of-the-congo": "CD",
  congo: "CG",
  "cote-d-ivoire": "CI",
  "ivory-coast": "CI",
  usa: "US",
  "the-occupied-palestinian-territories": "PS",
  palestine: "PS",
  "north-korea": "KP",
  "south-korea": "KR",
  "myanmar-burma": "MM",
  "the-gambia": "GM",
  "czech-republic": "CZ",
  eswatini: "SZ",
  "timor-leste": "TL",
};
/** Which advice pages exist and when each last changed. */
export async function adviceIndex() {
  const d = await getJSON(GOV);
  const out = {};
  for (const c of d.links?.children || []) {
    const slug = c.base_path?.split("/").pop();
    const cc = SLUG[slug] || countryByName(c.details?.country?.name || "")?.cc;
    if (cc && /^[a-z0-9-]+$/.test(slug))
      out[cc] = {
        cc,
        slug,
        changed: Date.parse(c.public_updated_at) || 0,
        note: String(c.details?.change_description || "")
          .trim()
          .slice(0, 240),
        url: "https://www.gov.uk/foreign-travel-advice/" + slug,
      };
  }
  if (Object.keys(out).length < 100) throw new Error("page layout changed");
  return out;
}
export const adviceLevel = codes => {
  const l = (codes || [])
    .map(c => ADVICE[c])
    .filter(Boolean)
    .sort((a, b) => b[0] - a[0]);
  return { level: l[0]?.[0] || 0, words: l.length ? l.map(x => x[1]) : ["No warning against travel"] };
};
/** The warnings page of a country's travel advice, as plain blocks of text in order. */
function blocks(d) {
  const page = d.details?.parts?.find(p => /^warnings/.test(p.slug))?.body;
  const body = typeof page === "string" ? page : page?.find(x => x.content_type === "text/html")?.content;
  if (!body) return [];
  return [...readPage(body).querySelectorAll("h2,h3,h4,p,li")]
    .filter(e => !(e.tagName === "P" && e.closest("li")))
    .map(e => ({ tag: e.tagName.toLowerCase(), text: e.textContent.replace(/\s+/g, " ").trim() }))
    .filter(b => b.text)
    .slice(0, 400);
}
export const adviceText = async slug => blocks(await getJSON(`${GOV}/${slug}`));
const ADVISES = /advises? (?:\w+ )?against (?:all|travel)/i;
/** Only the parts that advise against travel, which is where regions are named: sections about nothing else, and single paragraphs elsewhere with the list that follows them. */
export function against(list) {
  let section = false;
  let para = false;
  return list
    .filter(({ tag, text }) => {
      if (tag === "h2") section = ADVISES.test(text);
      if (tag !== "li") para = tag === "p" && ADVISES.test(text);
      return tag === "h2" || section || para;
    })
    .filter((b, i, l) => b.tag !== "h2" || (l[i + 1] && l[i + 1].tag !== "h2"))
    .slice(0, 160)
    .map(b => ({ tag: b.tag, text: b.text.slice(0, 400) }));
}
/** The level of a country's warning, and the wording where only parts of it are covered or some parts are worse. */
export async function adviceFor(slug) {
  const d = await getJSON(`${GOV}/${slug}`);
  const a = adviceLevel(d.details?.alert_status);
  return a.level > 0 && a.level < 4 ? { ...a, parts: against(blocks(d)) } : a;
}
