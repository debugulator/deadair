// Builds site/data/travel.json: the travel warning levels set by the US State Department and Global Affairs Canada. Browsers aren't allowed to read either list directly.
import fs from "node:fs";
import { get, live, publish, direct } from "./lib.mjs";
import { loadGeo, countryByName, ctry } from "../site/core/geo.js";

const US = "https://cadataapi.state.gov/api/TravelAdvisories";
const CA = "https://data.international.gc.ca/travel-voyage/index-alpha-eng.json";
const day = t => new Date(t).toISOString().slice(0, 10);
const NAMES = {
  "The West Bank": "PS",
  Gaza: "PS",
  "West Bank": "PS",
  Burma: "MM",
  Macau: "MO",
  "The Gambia": "GM",
  "The Bahamas": "BS",
  "Kyrgyz Republic": "KG",
  "The Kyrgyz Republic": "KG",
  Naoero: "NR",
  "Republic of Congo": "CG",
  "Republic of the Congo": "CG",
  "Democratic Republic of the Congo": "CD",
  "North Korea": "KP",
  "South Korea": "KR",
  "Mainland China": "CN",
  China: "CN",
  Turkey: "TR",
  Türkiye: "TR",
  "Cote d Ivoire": "CI",
  "Côte d'Ivoire": "CI",
  Micronesia: "FM",
  "Timor-Leste": "TL",
  "Cabo Verde": "CV",
  Czechia: "CZ",
};

/** {country: [level 1 to 4, date issued, link]}. The list uses old US country codes, so countries are matched by name. */
export function american(list) {
  const out = {};
  const lost = [];
  for (const x of list) {
    const m = /^(.*?)(?: Travel Advisory)? - Level ([1-4])\b/.exec(String(x.Title).trim());
    const t = Date.parse(x.Updated);
    if (!m || !Number.isFinite(t)) continue;
    const cc = NAMES[m[1]] || countryByName(m[1])?.cc;
    if (!cc) {
      lost.push(m[1]);
      continue;
    }
    const url = /^https:\/\/travel\.state\.gov\/[\w/.-]+$/.test(x.Link) ? x.Link : "https://travel.state.gov/";
    if (!out[cc] || +m[2] > out[cc][0]) out[cc] = [+m[2], day(t), url];
  }
  return { list: out, lost };
}
/** {country: [level 0 to 3, 1 if parts of it are worse, date, link]}, plus when the file was made. */
export function canadian(d) {
  const out = {};
  for (const [cc, x] of Object.entries(d.data || {}))
    if (/^[A-Z]{2}$/.test(cc) && [0, 1, 2, 3].includes(x["advisory-state"]))
      out[cc] = [
        x["advisory-state"],
        x["has-regional-advisory"] ? 1 : 0,
        day(x["date-published"].timestamp * 1000),
        "https://travel.gc.ca/destinations/" + String(x.eng?.["url-slug"] || "").replace(/[^a-z0-9-]/g, ""),
      ];
  return { made: day(d.metadata.generated.timestamp * 1000), list: out };
}
const good = (p, n) =>
  p &&
  Object.keys(p.list || {}).length >= n &&
  Object.entries(p.list).every(([k, v]) => /^[A-Z]{2}$/.test(k) && Array.isArray(v) && Number.isInteger(v[0]));
export function check(d) {
  if (!good(d?.us, 150) && !good(d?.ca, 150)) throw new Error("neither list looks right");
  for (const k of ["us", "ca"]) if (d[k] && !good(d[k], 150)) delete d[k];
  return d;
}

async function build() {
  globalThis.fetch = (real => (u, o) =>
    typeof u === "string" && u.startsWith("data/")
      ? Promise.resolve(Response.json(JSON.parse(fs.readFileSync(new URL("../site/" + u, import.meta.url)))))
      : real(u, o))(globalThis.fetch);
  await loadGeo();
  const out = {};
  const old = await live("travel.json").catch(() => ({}));
  try {
    const { list, lost } = american(JSON.parse(await get(US, { max: 30e6 })));
    out.us = { made: day(Date.now()), list };
    if (lost.length) console.log("No match for: " + lost.join(", "));
  } catch (e) {
    console.warn(`::warning::The US list couldn't be read (${e.message}). Keeping the last copy.`);
    if (old.us) out.us = old.us;
  }
  try {
    out.ca = canadian(JSON.parse(await get(CA, { max: 10e6 })));
  } catch (e) {
    console.warn(`::warning::Canada's list couldn't be read (${e.message}). Keeping the last copy.`);
    if (old.ca) out.ca = old.ca;
  }
  return out;
}
if (direct(import.meta.url)) {
  const d = await publish("travel.json", build, check);
  if (d)
    console.log(
      ["us", "ca"]
        .map(k =>
          d[k]
            ? `${k}: ${Object.keys(d[k].list).length} of ${ctry.size} countries, as of ${d[k].made}, Cuba ${d[k].list.CU?.[0]}`
            : k + ": missing",
        )
        .join(". "),
    );
}
