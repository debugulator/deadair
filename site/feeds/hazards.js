// Official disaster and health alerts from around the world.
import { DAY } from "../core/time.js";
import { getJSON, utc } from "./http.js";
import { cut } from "../core/text.js";
import { findPlace, countryByName, regionPoint } from "../core/geo.js";
import { currentEvents } from "./wikipedia.js";

/* ---------- Disasters ---------- */

async function usgs() {
  const [day, week] = await Promise.all(
    ["2.5_day", "4.5_week"].map(f => getJSON(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${f}.geojson`)),
  );
  const seen = new Set();
  const out = [];
  for (const f of [...day.features, ...week.features]) {
    if (seen.has(f.id) || f.properties.type !== "earthquake" || (f.properties.mag < 3.5 && !(f.properties.felt >= 25)))
      continue;
    seen.add(f.id);
    const p = f.properties;
    const [lon, lat, depth] = f.geometry.coordinates;
    const m = p.mag;
    const sev = p.alert === "red" || p.alert === "orange" || m >= 7 ? 3 : p.alert === "yellow" || m >= 5.8 ? 2 : 1;
    out.push({
      id: "usgs:" + f.id,
      src: "USGS",
      cat: "quake",
      sev,
      mag: m,
      title: `Magnitude ${m.toFixed(1)} earthquake`,
      place: p.place || "",
      lon,
      lat,
      time: p.time,
      url: p.url,
      facts: [
        ["Depth", Math.round(depth) + " km"],
        p.felt && ["Felt reports", p.felt.toLocaleString()],
        p.tsunami && ["Tsunami", "Check official tsunami centres"],
        p.alert && ["USGS impact alert", p.alert],
      ].filter(Boolean),
    });
  }
  return out;
}
const GD = { EQ: "quake", TC: "storm", FL: "flood", VO: "volcano", WF: "fire", DR: "drought" };
async function gdacs() {
  const d = await getJSON("https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP");
  return d.features
    .filter(f => f.geometry?.type === "Point" && GD[f.properties.eventtype])
    .map(f => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const cat = GD[p.eventtype];
      const started = utc(p.fromdate);
      const last = Math.min(Date.now(), Math.max(utc(p.todate), started));
      return {
        id: `gdacs:${p.eventtype}${p.eventid}`,
        src: "GDACS",
        cat,
        sev: { Orange: 2, Red: 3 }[p.alertlevel] || 1,
        mag: cat === "quake" ? p.severitydata?.severity : undefined,
        title: p.name || p.description,
        place: p.country || "",
        lon,
        lat,
        began: started,
        time: cat === "quake" ? started : last,
        ongoing: cat !== "quake" && p.iscurrent === "true",
        url: `https://www.gdacs.org/report.aspx?eventtype=${p.eventtype}&eventid=${p.eventid}`,
        facts: [
          ["GDACS alert", p.alertlevel],
          p.severitydata?.severitytext && ["Size", p.severitydata.severitytext],
          cat !== "quake" && ["Started", new Date(started).toUTCString().slice(5, 16)],
        ].filter(Boolean),
      };
    });
}
const EO = { wildfires: "fire", severeStorms: "storm", volcanoes: "volcano", floods: "flood" };
async function eonet() {
  const d = await getJSON(
    "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&category=wildfires,severeStorms,volcanoes,floods",
  );
  // The wildfire list includes planned burns. Those aren't emergencies.
  return d.events
    .filter(e => !/^prescribed fire/i.test(e.title) && EO[e.categories[0]?.id])
    .flatMap(e => {
      const g = e.geometry.at(-1);
      if (g?.type !== "Point") return [];
      const [lon, lat] = g.coordinates;
      const cat = EO[e.categories[0].id];
      const v = g.magnitudeValue;
      return [
        {
          id: "eonet:" + e.id,
          src: "NASA EONET",
          cat,
          sev: cat === "storm" && v >= 96 ? 3 : (cat === "storm" && v >= 64) || (cat === "fire" && v >= 50000) ? 2 : 1,
          title: e.title.replace(/^Wildfire (.+?),.*/, "$1 wildfire"),
          place: e.title.split(",").slice(1).join(",").trim(),
          lon,
          lat,
          time: utc(g.date),
          url: e.sources?.[0]?.url || e.link,
          track: cat === "storm" ? e.geometry.map(x => x.coordinates) : null,
          facts: v ? [[cat === "storm" ? "Wind" : "Size", v.toLocaleString() + " " + g.magnitudeUnit]] : [],
        },
      ];
    });
}
/** Roughly the middle of a shape. Of several shapes together, a point is the better guide. */
export function middle(g) {
  if (g.type === "Point") return g.coordinates;
  if (g.type === "GeometryCollection") return middle(g.geometries.find(x => x.type === "Point") || g.geometries[0]);
  const pts = g.type === "Polygon" ? g.coordinates[0] : g.coordinates.flatMap(p => p[0]);
  return pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
}
// Alerts that local officials send through the weather service. None of them are about weather.
const CIVIL =
  "Evacuation Immediate,Civil Danger Warning,Civil Emergency Message,Shelter In Place Warning,Nuclear Power Plant Warning,Radiological Hazard Warning,Hazardous Materials Warning,Law Enforcement Warning,911 Telephone Outage Emergency";
const GRAVEST = /evacuation|civil danger|shelter|nuclear|radiological/i;
async function nws() {
  const base = "https://api.weather.gov/alerts/active?status=actual&";
  const sets = await Promise.all(
    [
      "severity=Extreme",
      "event=" + encodeURIComponent("Tsunami Warning,Tsunami Watch,Tsunami Advisory"),
      "event=" + encodeURIComponent(CIVIL),
    ].map(q => getJSON(base + q)),
  );
  const seen = new Set();
  return sets
    .flatMap(s => s.features)
    .flatMap(f => {
      const p = f.properties;
      if (seen.has(p.id)) return [];
      seen.add(p.id);
      let at = f.geometry ? middle(f.geometry) : null;
      if (!at) {
        const st = (p.geocode?.UGC?.[0] || "").slice(0, 2);
        const r = regionPoint("US", "#" + st);
        if (r) at = [r.lon, r.lat];
      }
      if (!at) return [];
      return [
        {
          id: "nws:" + p.id,
          src: "US National Weather Service",
          warning: true,
          cat: CIVIL.includes(p.event) ? "incident" : "weather",
          sev: /tornado warning|tsunami warning|flash flood warning/i.test(p.event) || GRAVEST.test(p.event) ? 3 : 2,
          title: p.event,
          place: cut(p.areaDesc || "", 90),
          lon: at[0],
          lat: at[1],
          cc: "US",
          time: utc(p.sent),
          url: "https://www.weather.gov/alerts",
          facts: [
            [
              "Ends",
              p.ends || p.expires ? new Date(p.ends || p.expires).toUTCString().slice(5, 22) + " UTC" : "Not given",
            ],
          ],
          note: cut(p.headline || "", 200),
        },
      ];
    });
}
async function who() {
  const d = await getJSON(
    "https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=25&$select=Title,OverrideTitle,PublicationDate,UrlName",
  );
  return d.value.flatMap(v => {
    const title = (v.OverrideTitle || v.Title).trim();
    const where =
      title
        .split(/\s*[-–—,]\s*/)
        .slice(1)
        .reverse()
        .map(countryByName)
        .find(Boolean) || findPlace(title);
    return where
      ? [
          {
            id: "who:" + v.UrlName,
            src: "WHO",
            cat: "health",
            sev: /ebola|marburg|h5n1|plague/i.test(title) ? 2 : 1,
            title,
            place: where.name,
            lon: where.lon,
            lat: where.lat,
            cc: where.cc,
            rough: true,
            time: utc(v.PublicationDate),
            url: "https://www.who.int/emergencies/disease-outbreak-news/item/" + encodeURIComponent(v.UrlName),
            facts: [],
          },
        ]
      : [];
  });
}
export const EVENT_FEEDS = [
  { id: "usgs", name: "USGS earthquakes", every: 60, run: usgs },
  { id: "gdacs", name: "GDACS disaster alerts", every: 300, run: gdacs },
  { id: "eonet", name: "NASA natural events", every: 1800, run: eonet },
  { id: "nws", name: "US weather alerts", every: 120, run: nws },
  { id: "who", name: "WHO outbreak news", every: 21600, run: who },
  { id: "wiki", name: "Wikipedia current events", every: 600, run: currentEvents, reports: true },
];

/** Environment Canada warnings at its two higher levels, orange and red. Yellow ones are everyday bad weather. */
export async function canadaWeather() {
  const sets = await Promise.all(
    ["orange", "red"].map(c =>
      getJSON(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=300&risk_colour_en=${c}`),
    ),
  );
  return sets.flatMap((s, i) =>
    (s.features || []).flatMap(f => {
      const p = f.properties;
      if (!f.geometry || p.status_en === "ended" || Date.parse(p.expiration_datetime) < Date.now()) return [];
      const [lon, lat] = middle(f.geometry);
      const name = String(p.alert_name_en || "weather warning");
      return [
        {
          id: "eccc:" + f.id,
          src: "Environment Canada",
          warning: true,
          cat: "weather",
          sev: i ? 3 : 2,
          title: name[0].toUpperCase() + name.slice(1),
          place: `${p.feature_name_en}, ${p.province}`,
          lon,
          lat,
          cc: "CA",
          time: Date.parse(p.publication_datetime),
          url: "https://weather.gc.ca/warnings/index_e.html",
          note: cut(String(p.alert_text_en || "").replace(/\s+/g, " "), 400),
          facts: [
            ["Level", i ? "Red, the highest" : "Orange"],
            ["Ends", new Date(p.event_end_datetime || p.expiration_datetime).toUTCString().slice(5, 22) + " UTC"],
          ],
        },
      ];
    }),
  );
}
/** Evacuation orders in British Columbia changed in the past 30 days, one entry per event. */
export async function bcEvacuations() {
  const d = await getJSON(
    "https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/Evacuation_Orders_and_Alerts/FeatureServer/0/query?where=1%3D1&outFields=EVENT_NAME,EVENT_TYPE,ORDER_ALERT_STATUS,ISSUING_AGENCY,MULTI_SOURCED_POPULATION,MULTI_SOURCED_HOMES,DATE_MODIFIED&returnGeometry=false&returnCentroid=true&outSR=4326&f=json",
  );
  if (d.error) throw new Error("the map service returned an error");
  const by = new Map();
  for (const { attributes: a, centroid: c } of d.features || [])
    if (a.ORDER_ALERT_STATUS === "Order" && c && Date.now() - a.DATE_MODIFIED < 30 * DAY) {
      const e = by.get(a.EVENT_NAME) || by.set(a.EVENT_NAME, { ...a, c, people: 0, homes: 0 }).get(a.EVENT_NAME);
      e.people += a.MULTI_SOURCED_POPULATION || 0;
      e.homes += a.MULTI_SOURCED_HOMES || 0;
      e.DATE_MODIFIED = Math.max(e.DATE_MODIFIED, a.DATE_MODIFIED);
    }
  return [...by.values()].map(e => ({
    id: "bc:" + e.EVENT_NAME,
    src: "Emergency Info BC",
    cat: /fire/i.test(e.EVENT_TYPE) ? "fire" : /flood|slide|debris/i.test(e.EVENT_TYPE) ? "flood" : "incident",
    sev: e.people >= 5000 || e.homes >= 2000 ? 3 : e.people >= 250 || e.homes >= 100 ? 2 : 1,
    title: "Evacuation order: " + e.EVENT_NAME,
    place: `${e.ISSUING_AGENCY}, British Columbia`,
    lon: e.c.x,
    lat: e.c.y,
    cc: "CA",
    time: e.DATE_MODIFIED,
    ongoing: true,
    url: "https://www.emergencyinfobc.gov.bc.ca/",
    facts: [
      ["Homes", e.homes.toLocaleString("en")],
      ["People", e.people.toLocaleString("en")],
    ],
  }));
}
