// Background fetched on request or shown beside the news: who governs, internet routes, space weather and rain radar.
import { DAY } from "../core/time.js";
import { getJSON } from "./http.js";

/* ---------- Country background, fetched when a country is opened ---------- */
export async function facts(cc) {
  if (!/^[A-Z]{2}$/.test(cc)) return null;
  const q = `SELECT ?hosLabel ?hogLabel ?formLabel ?pop WHERE { ?c wdt:P297 "${cc}" . OPTIONAL{?c wdt:P35 ?hos} OPTIONAL{?c wdt:P6 ?hog} OPTIONAL{?c wdt:P122 ?form} OPTIONAL{?c wdt:P1082 ?pop} SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,fr,de" } } LIMIT 12`;
  const rows = (await getJSON("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q))).results
    .bindings;
  const uniq = k => [...new Set(rows.map(r => r[k]?.value).filter(v => v && !/^Q\d+$/.test(v)))];
  return {
    state: uniq("hosLabel").slice(0, 2),
    gov: uniq("hogLabel").slice(0, 2),
    form: uniq("formLabel").slice(0, 3),
    pop: +uniq("pop")[0] || 0,
  };
}
/** How many internet routes the world can see for a country, per day for two weeks. */
export async function routes(cc) {
  const d = await getJSON(
    `https://stat.ripe.net/data/country-routing-stats/data.json?resource=${cc.toLowerCase()}&resolution=1d&starttime=${new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)}`,
  );
  return (d.data?.stats || [])
    .map(s => ({ day: Date.parse(s.stats_date + "Z"), n: +s.v4_prefixes_ris }))
    .filter(x => x.n > 0);
}
export async function spaceWeather() {
  const d = (await getJSON("https://services.swpc.noaa.gov/products/noaa-scales.json"))["0"];
  return { radio: +d.R.Scale || 0, radiation: +d.S.Scale || 0, geomagnetic: +d.G.Scale || 0 };
}
export async function radar() {
  const d = await getJSON("https://api.rainviewer.com/public/weather-maps.json");
  const f = d.radar.past.at(-1);
  return f ? `${d.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png` : null;
}

/** Federal disaster declarations for one state in the past four months, one line per disaster. */
export async function fema(code) {
  if (!/^[A-Z]{2}$/.test(code)) return [];
  const from = new Date(Date.now() - 120 * DAY).toISOString().slice(0, 10);
  const q = `$orderby=declarationDate desc&$top=1000&$filter=state eq '${code}' and declarationDate ge '${from}'&$select=femaDeclarationString,disasterNumber,declarationType,declarationDate,incidentType,declarationTitle,incidentBeginDate,incidentEndDate,designatedArea`;
  return group(
    (await getJSON("https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?" + encodeURI(q)))
      .DisasterDeclarationsSummaries || [],
  );
}
const TYPE = { DR: "Major disaster", EM: "Emergency", FM: "Fire management help" };
export function group(rows) {
  const by = new Map();
  for (const r of rows) {
    const o =
      by.get(r.femaDeclarationString) || by.set(r.femaDeclarationString, { ...r, n: 0 }).get(r.femaDeclarationString);
    o.n++;
  }
  return [...by.values()].map(r => ({
    id: r.femaDeclarationString,
    type: TYPE[r.declarationType] || "Declaration",
    title: r.declarationTitle
      .toLowerCase()
      .replace(/^./, c => c.toUpperCase())
      .replace(
        /\b(hurricane|tropical storm|typhoon) (\w)/gi,
        (_, a, b) => a[0].toUpperCase() + a.slice(1) + " " + b.toUpperCase(),
      ),
    declared: Date.parse(r.declarationDate),
    from: Date.parse(r.incidentBeginDate),
    to: r.incidentEndDate ? Date.parse(r.incidentEndDate) : null,
    areas: r.n,
    url: "https://www.fema.gov/disaster/" + +r.disasterNumber,
  }));
}
