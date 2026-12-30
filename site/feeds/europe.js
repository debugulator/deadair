// Official warnings from European governments. Same bar as for the US and Canada: only the two highest levels, because yellow ones are everyday bad weather.
// These are the services that let a web page read them directly. EU-wide MeteoAlarm, and Germany's, France's and Switzerland's civil alerts, don't.
import { DAY } from "../core/time.js";
import { ctry, regionPoint, findPlace } from "../core/geo.js";
import { cut } from "../core/text.js";
import { getJSON, utc } from "./http.js";
import { middle } from "./hazards.js";

export const ends = t => ["Ends", t ? new Date(t).toUTCString().slice(5, 22) + " UTC" : "Not given"];
const LEVEL = { 2: "Orange", 3: "Red" };
const mean = l =>
  l.reduce((a, p) => ({ lon: a.lon + p.lon / l.length, lat: a.lat + p.lat / l.length }), { lon: 0, lat: 0 });
/** The middle of the named regions, or of the country when none is known. */
export function spot(cc, names) {
  const at = names.map(n => regionPoint(cc, n)).filter(Boolean);
  return at.length ? mean(at) : { lon: ctry.get(cc)?.lon, lat: ctry.get(cc)?.lat, rough: true };
}
/** Many small districts under one warning become one entry, so a storm doesn't cover the map in markers. */
const groups = (list, key) => {
  const m = new Map();
  for (const x of list) (m.get(key(x)) || m.set(key(x), []).get(key(x))).push(x);
  return [...m];
};
export const list = (l, most = 4) =>
  l.slice(0, most).join(", ") + (l.length > most ? ` and ${l.length - most} more` : "");
/** What a warning is for, in English, from the first pattern that fits. */
const kind = (table, s) => table.find(([re]) => re.test(s))?.[1] || "severe weather";
export const warning = o => ({
  cat: "weather",
  warning: true,
  facts: [],
  ...o,
  time: Math.min(Date.now(), o.time || Date.now()),
});

const GERMAN = [
  [/GEWITTER/, "thunderstorm"],
  [/ORKAN|STURM|BÖEN/, "wind"],
  [/REGEN/, "heavy rain"],
  [/SCHNEE/, "snow"],
  [/GLATT|GLÄTTE|EIS/, "ice"],
  [/TAUWETTER/, "thaw and flood"],
  [/HITZE/, "heat"],
  [/FROST/, "frost"],
];
const LANDER = {
  BW: "Baden-Württemberg",
  BY: "Bavaria",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hesse",
  MV: "Mecklenburg-Vorpommern",
  NI: "Lower Saxony",
  NW: "North Rhine-Westphalia",
  RP: "Rhineland-Palatinate",
  SL: "Saarland",
  SN: "Saxony",
  ST: "Saxony-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thuringia",
};
async function germany() {
  const d = await getJSON(
    "https://maps.dwd.de/geoserver/dwd/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=dwd:Warnungen_Landkreise&outputFormat=application/json&CQL_FILTER=" +
      encodeURIComponent("SEVERITY IN ('Severe','Extreme')"),
  );
  const live = d.features.filter(f => f.geometry && Date.parse(f.properties.EXPIRES) > Date.now());
  const of = f => [f.properties.GC_STATE, f.properties.SEVERITY, kind(GERMAN, f.properties.EVENT)].join("|");
  return groups(live, of).map(([k, l]) => {
    const [land, level, what] = k.split("|");
    const p = l[0].properties;
    const at = mean(l.map(f => middle(f.geometry)).map(([lon, lat]) => ({ lon, lat })));
    return warning({
      id: `dwd:${k}`,
      src: "German Weather Service",
      sev: level === "Extreme" ? 3 : 2,
      title: `${level} ${what} warning`,
      place: `${list([...new Set(l.map(f => f.properties.AREADESC))])}, ${LANDER[land] || "Germany"}`,
      ...at,
      cc: "DE",
      time: Math.min(...l.map(f => Date.parse(f.properties.SENT))),
      url: "https://www.dwd.de/EN/weather/warnings/warnings_node.html",
      note: cut(p.DESCRIPTION || "", 400),
      facts: [
        ["Level", `${level}, ${level === "Extreme" ? 4 : 3} of 4`],
        ends(Math.max(...l.map(f => Date.parse(f.properties.EXPIRES)))),
      ],
    });
  });
}

const FLOODS = "https://environment.data.gov.uk/flood-monitoring/id/";
const places = new Map(); // where each flood area is never changes, so ask once
async function england() {
  const d = await getJSON(FLOODS + "floods?min-severity=2");
  const live = d.items.filter(f => f.severityLevel <= 2);
  const sets = groups(live, f => `${f.severityLevel}|${f.floodArea?.county || f.eaAreaName || "England"}`);
  return Promise.all(
    sets.map(async ([k, l]) => {
      const [level, county] = k.split("|");
      const code = l[0].floodAreaID;
      if (!places.has(code)) {
        const a = await getJSON(FLOODS + "floodAreas/" + encodeURIComponent(code)).catch(() => null);
        if (a?.items?.lat) places.set(code, { lon: a.items.long, lat: a.items.lat });
      }
      return warning({
        id: `eafl:${k}`,
        src: "Environment Agency",
        sev: level === "1" ? 3 : 2,
        title: `${level === "1" ? "Severe flood warning" : "Flood warning"}: ${l.length === 1 ? "1 area" : l.length + " areas"}`,
        place: `${county}, England`,
        ...(places.get(code) || spot("GB", ["England", county])),
        cc: "GB",
        time: Math.max(...l.map(f => utc(f.timeSeverityChanged || f.timeRaised))),
        url: "https://check-for-flooding.service.gov.uk/alerts-and-warnings",
        note: cut(String(l[0].message || "").replace(/\s+/g, " "), 400),
        facts: [
          ["Level", level === "1" ? "Danger to life" : "Flooding is expected"],
          ["Where", list(l.map(f => f.description))],
        ],
      });
    }),
  );
}

const SAFE = /\b(test|proefalarm|controlebericht|weer veilig|eindbericht|vervalt|hersteld)\b/i;
const DUTCH = [
  [/natuurbrand|bosbrand|heidebrand/i, "fire", "Wildfire"],
  [/overstrom|hoogwater|wateroverlast/i, "flood", "Flooding"],
  [/explosie|ontploffing/i, "incident", "Explosion"],
  [/gevaarlijke stof|gaslek|chemisch|ammoniak/i, "incident", "Dangerous substance released"],
  [/\bbrand\b|rook/i, "incident", "Fire with smoke"],
  [/stroom|elektriciteit/i, "incident", "Power cut"],
  [/storm|orkaan|code rood/i, "weather", "Storm"],
];
const GRAVE = /evacu|levensgevaar|explosie|ontploffing|overstrom|gevaarlijke stof|code rood/i;
/** NL-Alert, the messages sent to every phone in an area. They come with a map of where each went. */
async function netherlands() {
  const d = await getJSON("https://api.public-warning.app/api/v1/providers/nl-alert/alerts");
  return d.data.flatMap(a => {
    const time = Date.parse(a.start_at);
    if (SAFE.test(a.message) || Date.now() - time > 3 * DAY) return [];
    const shape = String(a.area?.[0] || "")
      .split(" ")
      .map(p => p.split(",").map(Number))
      .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon))
      .map(([lat, lon]) => ({ lat, lon }));
    if (!shape.length) return [];
    const [, cat, what] = DUTCH.find(([re]) => re.test(a.message)) || [0, "incident", "Emergency alert"];
    const town = /\b(?:in|omgeving)\s+((?:(?:Den|De|Het|Sint|Bergen op|Capelle aan den)\s)?\p{Lu}[\p{L}'’-]+)/u.exec(
      a.message,
    )?.[1];
    return [
      {
        id: "nl:" + a.id,
        src: "NL-Alert",
        cat,
        sev: GRAVE.test(a.message) ? 2 : 1,
        title: `${what}${town ? " in " + town : ""}, sent to phones nearby`,
        place: `${town || "Netherlands"}${town ? ", Netherlands" : ""}`,
        ...mean(shape),
        cc: "NL",
        time,
        url: "https://www.nl-alert.nl",
        note: cut(a.message.split("***").at(-1).trim(), 400),
        facts: [ends(a.stop_at)],
      },
    ];
  });
}

const NVE = "https://api01.nve.no/hydrology/forecast/";
/** Norway's weather service covers weather, and its water and energy directorate covers floods, landslides and avalanches. */
async function norway() {
  const [met, flood, slide, snow] = await Promise.all([
    getJSON("https://api.met.no/weatherapi/metalerts/2.0/current.json?lang=en"),
    getJSON(NVE + "flood/v1.0.10/api/CountyOverview/2"),
    getJSON(NVE + "landslide/v1.0.10/api/CountyOverview/2"),
    getJSON(NVE + "avalanche/v6.3.0/api/RegionSummary/Simple/2"),
  ]);
  const weather = met.features.flatMap(f => {
    const p = f.properties;
    const sev = { Orange: 2, Red: 3 }[p.riskMatrixColor];
    if (!sev || p.geographicDomain !== "land" || !f.geometry) return [];
    const [lon, lat] = middle(f.geometry);
    return warning({
      id: "metno:" + p.id,
      src: "Norwegian Meteorological Institute",
      sev,
      title: `${LEVEL[sev]} ${String(p.eventAwarenessName || p.event).toLowerCase()} warning`,
      place: `${cut(String(p.area), 90)}, Norway`,
      lon,
      lat,
      cc: "NO",
      time: Date.parse(f.when?.interval?.[0]),
      url: "https://www.yr.no/en/warnings",
      note: cut(p.description || "", 400),
      facts: [["Level", LEVEL[sev]], ends(f.when?.interval?.[1])],
    });
  });
  const ground = [
    [flood, "flood"],
    [slide, "landslide"],
  ].flatMap(([l, what]) =>
    l
      .filter(c => +c.HighestActivityLevel >= 3)
      .map(c => {
        const sev = +c.HighestActivityLevel >= 4 ? 3 : 2;
        return warning({
          id: `nve:${what}:${c.Id}`,
          src: "Norwegian Water Directorate",
          sev,
          title: `${LEVEL[sev]} ${what} warning`,
          place: `${c.Name}, Norway`,
          ...spot("NO", [c.Name]),
          cc: "NO",
          url: "https://www.varsom.no/en/",
          facts: [["Level", LEVEL[sev]]],
        });
      }),
  );
  const steep = snow.filter(r => +r.AvalancheWarningList?.[0]?.DangerLevel >= 4);
  if (steep.length)
    ground.push(
      warning({
        id: "nve:avalanche",
        src: "Norwegian Water Directorate",
        sev: steep.some(r => +r.AvalancheWarningList[0].DangerLevel >= 5) ? 3 : 2,
        title: "High avalanche danger",
        place: `${list(steep.map(r => r.Name))}, Norway`,
        ...spot("NO", []),
        cc: "NO",
        url: "https://www.varsom.no/en/",
      }),
    );
  return [...weather, ...ground];
}

/** Weather and flood warnings, and VMA: emergency announcements to the public. */
async function sweden() {
  const [smhi, vma] = await Promise.all([
    getJSON("https://opendata-download-warnings.smhi.se/ibww/api/version/1/warning.json"),
    getJSON("https://vmaapi.sr.se/api/v3/alerts"),
  ]);
  const weather = smhi.flatMap(w =>
    w.warningAreas.flatMap(a => {
      const sev = { ORANGE: 2, RED: 3 }[a.warningLevel?.code];
      const g = a.area?.geometry;
      if (!sev || !g || (a.approximateEnd && Date.parse(a.approximateEnd) < Date.now())) return [];
      const [lon, lat] = middle(g);
      return warning({
        id: "smhi:" + a.id,
        src: "Swedish Meteorological Institute",
        sev,
        title: `${LEVEL[sev]} warning: ${w.event.en.toLowerCase()}`,
        place: `${a.areaName.en || a.areaName.sv}, Sweden`,
        lon,
        lat,
        cc: "SE",
        time: Date.parse(a.published),
        url: "https://www.smhi.se/en/weather/warnings-and-advisories/warnings-and-advisories",
        note: cut(a.descriptions?.map(x => x.text?.en).find(Boolean) || "", 400),
        facts: [["Level", LEVEL[sev]], ends(a.approximateEnd)],
      });
    }),
  );
  const told = vma.alerts.flatMap(a => {
    const i = a.info?.find(x => /^en/i.test(x.language)) || a.info?.[0];
    if (!i || a.status !== "Actual" || a.msgType === "Cancel") return [];
    const names = (i.area || []).map(x => x.areaDesc);
    return {
      id: "vma:" + a.identifier,
      src: "Sweden's emergency announcements",
      cat: "incident",
      sev: 2,
      title: "Emergency announcement to the public (VMA)",
      place: `${list(names) || "Sweden"}, Sweden`,
      ...spot(
        "SE",
        names.flatMap(n => [n, n.replace(/s? län$/, "")]),
      ),
      cc: "SE",
      time: Math.min(Date.now(), Date.parse(a.sent)),
      url: "https://www.krisinformation.se/en",
      note: cut(i.description || "", 400),
      facts: [ends(i.expires)],
    };
  });
  return [...weather, ...told];
}

async function ireland() {
  const d = await getJSON("https://www.met.ie/Open_Data/json/warning_IRELAND.json");
  return d.flatMap(w => {
    const sev = { orange: 2, red: 3 }[String(w.level).toLowerCase()];
    if (!sev || Date.parse(w.expiry) < Date.now()) return [];
    const where = /\bfor (.+)$/.exec(w.headline || "")?.[1] || "Ireland";
    return warning({
      id: "metie:" + (w.capId || w.id),
      src: "Met Éireann",
      sev,
      title: `${LEVEL[sev]} ${String(w.type || "weather").toLowerCase()} warning`,
      place: where === "Ireland" ? where : `${cut(where, 90)}, Ireland`,
      ...spot(
        "IE",
        where.split(/,|\band\b/).map(s => s.trim()),
      ),
      cc: "IE",
      time: Date.parse(w.issued),
      url: "https://www.met.ie/warnings",
      note: cut(w.description || "", 400),
      facts: [["Level", LEVEL[sev]], ends(w.expiry)],
    });
  });
}

const AUSTRIAN = ["weather", "wind", "heavy rain", "snow", "ice", "thunderstorm", "heat", "cold"];
const STATES = [
  "", // they start at 1
  "Burgenland",
  "Carinthia",
  "Lower Austria",
  "Upper Austria",
  "Salzburg",
  "Styria",
  "Tyrol",
  "Vorarlberg",
  "Vienna",
];
/** Austria draws its warnings on its own map grid, but lists the towns too, and a town's number starts with its state. */
async function austria() {
  const d = await getJSON("https://warnungen.zamg.at/wsapp/api/getWarnstatus");
  return d.features.flatMap(({ properties: p }) => {
    const sev = +p.wlevel;
    if (!LEVEL[sev] || p.end * 1000 < Date.now()) return [];
    const names = [...new Set((p.gemeinden || []).map(g => STATES[+String(g)[0]]).filter(Boolean))];
    return warning({
      id: "zamg:" + p.warnid,
      src: "GeoSphere Austria",
      sev,
      title: `${LEVEL[sev]} ${AUSTRIAN[p.wtype] || AUSTRIAN[0]} warning`,
      place: `${list(names)}${names.length ? ", " : ""}Austria`,
      ...spot("AT", names),
      cc: "AT",
      time: p.start * 1000,
      url: "https://warnungen.zamg.at/",
      facts: [["Level", LEVEL[sev]], ends(p.end * 1000)],
    });
  });
}

const PORTUGUESE = [
  [/mar[ií]tima/i, "coastal waves"],
  [/vento/i, "wind"],
  [/precipita/i, "heavy rain"],
  [/neve/i, "snow"],
  [/trovoada/i, "thunderstorm"],
  [/quente/i, "heat"],
  [/frio/i, "cold"],
  [/nevoeiro/i, "fog"],
];
let towns = null;
async function portugal() {
  const d = await getJSON("https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json");
  const live = d.filter(
    w =>
      /^(orange|red)$/.test(w.awarenessLevelID) &&
      utc(w.endTime) > Date.now() &&
      utc(w.startTime) < Date.now() + 1.5 * DAY,
  );
  if (!live.length) return [];
  towns ??= (await getJSON("https://api.ipma.pt/open-data/distrits-islands.json")).data;
  const of = w => `${w.awarenessLevelID}|${kind(PORTUGUESE, w.awarenessTypeName)}`;
  return groups(live, of).map(([k, l]) => {
    const [level, what] = k.split("|");
    const at = [...new Set(l.map(w => w.idAreaAviso))]
      .map(id => towns.find(t => t.idAreaAviso === id))
      .filter(Boolean)
      .map(t => ({ name: t.local, lon: +t.longitude, lat: +t.latitude }));
    const sev = level === "red" ? 3 : 2;
    return warning({
      id: "ipma:" + k,
      src: "Portuguese weather institute",
      sev,
      title: `${LEVEL[sev]} ${what} warning`,
      place: `${list(at.map(t => t.name))}${at.length ? ", " : ""}Portugal`,
      ...(at.length ? mean(at) : spot("PT", [])),
      cc: "PT",
      time: Math.min(...l.map(w => utc(w.startTime))),
      url: "https://www.ipma.pt/en/otempo/prev-sam/",
      note: cut(l[0].text || "", 400),
      facts: [["Level", LEVEL[sev]], ends(Math.max(...l.map(w => utc(w.endTime))))],
    });
  });
}

const POLISH = [
  [/burz/i, "thunderstorm"],
  [/wiatr/i, "wind"],
  [/deszcz|opady deszczu/i, "heavy rain"],
  [/śnieg|śnież/i, "snow"],
  [/oblodzenie|gołoledź|marznąc/i, "ice"],
  [/upał/i, "heat"],
  [/mróz/i, "severe frost"],
  [/roztop/i, "thaw"],
  [/wezbranie|stan(y|ów) alarmow|powód/i, "flood"],
  [/susza/i, "drought"],
];
const WOJ = {
  "02": "dolnośląskie",
  "04": "kujawsko-pomorskie",
  "06": "lubelskie",
  "08": "lubuskie",
  10: "łódzkie",
  12: "małopolskie",
  14: "mazowieckie",
  16: "opolskie",
  18: "podkarpackie",
  20: "podlaskie",
  22: "pomorskie",
  24: "śląskie",
  26: "świętokrzyskie",
  28: "warmińsko-mazurskie",
  30: "wielkopolskie",
  32: "zachodniopomorskie",
};
/** It answers with a message instead of a list when there are no warnings. */
async function poland() {
  const base = "https://danepubliczne.imgw.pl/api/data/";
  const [sky, water] = await Promise.all([getJSON(base + "warningsmeteo"), getJSON(base + "warningshydro")]);
  const all = [...(Array.isArray(sky) ? sky : []), ...(Array.isArray(water) ? water : [])];
  return all.flatMap((w, i) => {
    const sev = +(w.stopien ?? w["stopień"]);
    const end = w.obowiazuje_do || w.data_do;
    if (!LEVEL[sev] || Date.parse(String(end).replace(" ", "T")) < Date.now()) return [];
    const what = w.nazwa_zdarzenia || w.zdarzenie || "";
    const names = [
      ...new Set([
        ...(w.teryt || []).map(t => WOJ[String(t).padStart(4, "0").slice(0, 2)]),
        ...(w.obszary || []).map(o => o.wojewodztwo),
      ]),
    ].filter(Boolean);
    return warning({
      id: `imgw:${w.id || w.numer || i}:${what}`,
      src: "Polish weather institute",
      sev,
      title: `${LEVEL[sev]} ${kind(POLISH, what)} warning`,
      place: `${list(names)}${names.length ? ", " : ""}Poland`,
      ...spot("PL", names),
      cc: "PL",
      time: Date.parse(String(w.opublikowano).replace(" ", "T")),
      url: "https://meteo.imgw.pl/",
      note: cut(w.tresc || w.przebieg || "", 400),
      facts: [["Level", LEVEL[sev]], ends(String(end).startsWith("9999") ? 0 : String(end).replace(" ", "T"))],
    });
  });
}

const DPC = "DPC-Bollettini-Criticita-Idrogeologica-Idraulica";
const ITALIAN = [
  [/TEMPORAL/, "thunderstorm"],
  [/IDROGEOLOGIC/, "flash flood and landslide"],
  [/IDRAULIC/, "river flood"],
];
/** The bulletin is prose under headings, such as "MODERATA CRITICITA' PER RISCHIO IDRAULICO / ALLERTA ARANCIONE: Liguria: ...". */
export function bulletin(html) {
  const out = [];
  let head = null;
  for (const l of String(html || "")
    .replace(/<br ?\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")) {
    const level = /ALLERTA (ARANCIONE|ROSSA|GIALLA)/.exec(l)?.[1];
    if (level) head = { sev: { ARANCIONE: 2, ROSSA: 3 }[level], what: kind(ITALIAN, l) };
    else if (head?.sev && /^[^:]{4,60}:/.test(l)) out.push({ ...head, region: l.split(":")[0].trim() });
  }
  return out;
}
/** Italy's Civil Protection publishes one bulletin a day, for today and tomorrow, as files on GitHub. The newest change says what it's called. */
async function italy() {
  const c = await getJSON(`https://api.github.com/repos/pcm-dpc/${DPC}/commits/master`);
  const name = /(\d{8}_\d{4})/.exec((c.files || []).map(f => f.filename).join(" "))?.[1];
  if (!name) throw new Error("the bulletin wasn't found");
  const b = await getJSON(`https://raw.githubusercontent.com/pcm-dpc/${DPC}/master/files/${name}.json`);
  const day = t => new Date(t).toLocaleDateString("sv", { timeZone: "Europe/Rome" });
  const issued = Date.parse(b.date);
  const age = Math.round((Date.parse(day(Date.now())) - Date.parse(day(issued))) / DAY);
  if (age > 1) return [];
  const now = bulletin((age ? b.tomorrow : b.today)?.html_descrition).map(x => ({ ...x, when: "Today" }));
  const next = age ? [] : bulletin(b.tomorrow?.html_descrition).map(x => ({ ...x, when: "Tomorrow" }));
  return groups([...now, ...next], x => x.region + "|" + x.what).map(([k, l]) => {
    const sev = Math.max(...l.map(x => x.sev));
    const { region, what } = l[0];
    return warning({
      id: "dpc:" + k,
      src: "Italian Civil Protection",
      sev,
      title: `${LEVEL[sev]} ${what} warning`,
      place: `${region}, Italy`,
      ...(regionPoint("IT", region) || findPlace(`in ${region}, Italy`) || spot("IT", [])),
      name: undefined,
      cc: "IT",
      time: issued,
      url: "https://mappe.protezionecivile.gov.it/en/risks-maps/bulletin-criticality/",
      facts: [
        ["Level", LEVEL[sev]],
        ["For", l.map(x => x.when).join(" and ")],
      ],
    });
  });
}

/** One feed per country, so one that fails doesn't take the others with it. every is in seconds. */
export const EUROPE = [
  { id: "nl", name: "Netherlands: NL-Alert", every: 300, run: netherlands },
  { id: "de", name: "Germany: weather warnings", every: 900, run: germany },
  { id: "gb", name: "England: flood warnings", every: 900, run: england },
  { id: "se", name: "Sweden: warnings and VMA", every: 600, run: sweden },
  { id: "no", name: "Norway: weather, floods, avalanches", every: 1200, run: norway },
  { id: "ie", name: "Ireland: weather warnings", every: 1200, run: ireland },
  { id: "at", name: "Austria: weather warnings", every: 1200, run: austria },
  { id: "pt", name: "Portugal: weather warnings", every: 1800, run: portugal },
  { id: "pl", name: "Poland: weather and floods", every: 1800, run: poland },
  { id: "it", name: "Italy: Civil Protection bulletin", every: 3600, run: italy },
];
