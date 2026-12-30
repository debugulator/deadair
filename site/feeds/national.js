// Official warnings from governments outside North America and Europe. Same bar as everywhere: the highest levels only, because the lower ones are everyday bad weather.
// These are the services that let a web page read them directly. Indonesia's also does, but its thunderstorm notices carry no level and cover most of the country every day.
import { DAY } from "../core/time.js";
import { cut } from "../core/text.js";
import { getJSON, utc } from "./http.js";
import { middle } from "./hazards.js";
import { ends, spot, groups, list, kind, warning } from "./official.js";

const plainText = s =>
  String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const upper = s => s[0].toUpperCase() + s.slice(1);

const BRAZILIAN = [
  [/tempestade|granizo/i, "thunderstorm"],
  [/acumulado|chuva/i, "heavy rain"],
  [/vend|vento/i, "wind"],
  [/onda de calor|calor/i, "heat"],
  [/umidade/i, "very dry air"],
  [/geada/i, "frost"],
  [/friagem|onda de frio|frio|temperatura/i, "cold"],
  [/neve/i, "snow"],
  [/ressaca/i, "coastal waves"],
];
/** Brazil, with the outline of each warning, so it can be told whether a place is inside one. */
async function brazil() {
  const d = await getJSON("https://apiprevmet3.inmet.gov.br/avisos/ativos");
  const live = [...(d.hoje || []), ...(d.futuro || [])].flatMap(w => {
    const sev = { 7: 2, 8: 3 }[w.id_severidade];
    const from = Date.parse(`${w.inicio}:00-03:00`.replace(" ", "T"));
    const until = Date.parse(`${w.fim}:00-03:00`.replace(" ", "T"));
    if (!sev || w.encerrado || !(until > Date.now()) || !(from < Date.now() + 1.5 * DAY)) return [];
    return [{ w, sev, from, until, shape: JSON.parse(w.poligono) }];
  });
  // A warning that lasts is sent again for each day, so the same kind for the same states is one entry.
  return groups(live, x => `${x.sev}|${x.w.descricao}|${x.w.estados}`).map(([, l]) => {
    const [{ w, sev, shape }] = l;
    const [lon, lat] = middle(shape);
    const states = String(w.estados || "")
      .split(",")
      .filter(Boolean);
    const from = Math.min(...l.map(x => x.from));
    const until = Math.max(...l.map(x => x.until));
    return warning({
      id: "inmet:" + w.id,
      src: "INMET, Brazil",
      sev,
      title: `${sev === 3 ? "Great danger" : "Danger"}: ${kind(BRAZILIAN, w.descricao)}`,
      place: `${list(states)}${states.length ? ", " : ""}Brazil`,
      lon,
      lat,
      outline: {
        type: "MultiPolygon",
        coordinates: l.flatMap(({ shape: g }) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)),
      },
      cc: "BR",
      time: from,
      from,
      until,
      url: "https://alertas2.inmet.gov.br/" + encodeURIComponent(w.id_aviso),
      facts: [["Level", sev === 3 ? "Red, the highest of 3" : "Orange, the second of 3"], ends(until)],
    });
  });
}

const PREFECTURES =
  "Hokkaido,Aomori,Iwate,Miyagi,Akita,Yamagata,Fukushima,Ibaraki,Tochigi,Gunma,Saitama,Chiba,Tokyo,Kanagawa,Niigata,Toyama,Ishikawa,Fukui,Yamanashi,Nagano,Gifu,Shizuoka,Aichi,Mie,Shiga,Kyoto,Osaka,Hyogo,Nara,Wakayama,Tottori,Shimane,Okayama,Hiroshima,Yamaguchi,Tokushima,Kagawa,Ehime,Kochi,Fukuoka,Saga,Nagasaki,Kumamoto,Oita,Miyazaki,Kagoshima,Okinawa".split(
    ",",
  );
// The agency's own codes. Rain, landslides and storm surges have a "danger" level below the highest. Wind and snow don't, so there an ordinary warning is the second highest.
const JAPANESE = {
  33: [3, "Heavy rain emergency warning"],
  39: [3, "Landslide emergency warning"],
  38: [3, "Storm surge emergency warning"],
  35: [3, "Violent wind emergency warning"],
  32: [3, "Blizzard emergency warning"],
  36: [3, "Heavy snow emergency warning"],
  37: [3, "High waves emergency warning"],
  43: [2, "Heavy rain danger warning, level 4"],
  49: [2, "Landslide danger warning, level 4"],
  48: [2, "Storm surge danger warning, level 4"],
  "05": [2, "Violent wind warning"],
  "02": [2, "Blizzard warning"],
  "06": [2, "Heavy snow warning"],
};
/** Japan. The file keeps warnings that were lifted long ago, so only ones marked as issued or continuing count. */
async function japan() {
  const d = await getJSON("https://www.jma.go.jp/bosai/warning/data/r8/map.json");
  const live = d.flatMap(r => {
    const time = Date.parse(r.reportDatetime);
    if (!(Date.now() - time < 3 * DAY)) return [];
    return (r.warning?.class10Items || []).flatMap(a =>
      (a.kinds || [])
        .filter(k => JAPANESE[k.code] && /^(発表|継続)$/.test(k.status))
        .map(k => ({ code: k.code, time, land: PREFECTURES[String(a.areaCode).slice(0, 2) - 1] })),
    );
  });
  return groups(
    live.filter(x => x.land),
    x => x.code,
  ).map(([code, l]) => {
    const [sev, title] = JAPANESE[code];
    const lands = [...new Set(l.map(x => x.land))];
    return warning({
      id: "jma:" + code,
      src: "Japan Meteorological Agency",
      sev,
      title,
      place: list(lands) + ", Japan",
      regions: lands,
      ...spot("JP", lands),
      cc: "JP",
      time: Math.max(...l.map(x => x.time)),
      url: "https://www.jma.go.jp/bosai/warning/#lang=en",
      facts: [["Level", sev === 3 ? "The highest" : "The second highest"], ["Where", list(lands, 12)], ends(null)],
    });
  });
}

/** Hong Kong's signals: typhoon signal 8 and up, red and black rainstorms, landslips and tsunamis. */
const SIGNALS = {
  TC8NE: 2,
  TC8SE: 2,
  TC8SW: 2,
  TC8NW: 2,
  TC9: 3,
  TC10: 3,
  WRAINR: 2,
  WRAINB: 3,
  WL: 2,
  WTMW: 3,
};
async function hongKong() {
  const d = await getJSON("https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=en");
  return Object.values(d).flatMap(w => {
    const sev = SIGNALS[w?.code];
    if (!sev || w.actionCode === "CANCEL" || Date.parse(w.expireTime) < Date.now()) return [];
    return [
      warning({
        id: "hko:" + w.code,
        src: "Hong Kong Observatory",
        sev,
        title: cut([w.type, w.name].filter(Boolean).join(" "), 90),
        place: "Hong Kong",
        lon: 114.17,
        lat: 22.3,
        cc: "HK",
        time: utc(w.issueTime),
        url: "https://www.hko.gov.hk/en/wxinfo/dailywx/wxwarntoday.htm",
        facts: [ends(Date.parse(w.expireTime) || null)],
      }),
    ];
  });
}

/* ---------- Australia: each state runs its own service, and all use the same three levels: Advice, Watch and Act, Emergency Warning ---------- */
const level = s => (/emergency warning/i.test(s) ? 3 : /watch and act/i.test(s) ? 2 : 0);
const NAME = { 2: "Watch and Act", 3: "Emergency Warning" };
const hazard = s =>
  /fire/i.test(s)
    ? "fire"
    : /flood|dam/i.test(s)
      ? "flood"
      : /hazmat|hazardous|chemical|smoke/i.test(s)
        ? "incident"
        : "weather";

async function newSouthWales() {
  const d = await getJSON("https://www.rfs.nsw.gov.au/feeds/majorIncidents.json");
  return d.features.flatMap(({ geometry, properties: p }) => {
    const sev = level(p.category);
    if (!sev || !geometry) return [];
    const [lon, lat] = middle(geometry);
    const say = Object.fromEntries(
      String(p.description)
        .split(/<br ?\/?>/)
        .map(x => x.split(/: (.*)/s).map(y => y.trim())),
    );
    return [
      warning({
        id: "rfs:" + p.guid,
        src: "NSW Rural Fire Service",
        cat: "fire",
        sev,
        title: `Bushfire ${NAME[sev]}: ${cut(p.title, 80)}`,
        place: `${say["COUNCIL AREA"] || p.title}, New South Wales, Australia`,
        lon,
        lat,
        cc: "AU",
        // The feed's own time is in UTC, written day first
        time: Date.parse(String(p.pubDate).replace(/^(\d+)\/(\d+)\/(\d+)/, "$3-$2-$1") + " UTC") || Date.now(),
        url: "https://www.rfs.nsw.gov.au/fire-information/fires-near-me",
        facts: [["Level", NAME[sev]], say.STATUS && ["Status", say.STATUS], say.SIZE && ["Size", say.SIZE]].filter(
          Boolean,
        ),
      }),
    ];
  });
}
async function victoria() {
  const d = await getJSON("https://emergency.vic.gov.au/public/events-geojson.json");
  return d.features.flatMap(({ geometry, properties: p }) => {
    const sev = p.feedType === "warning" ? level([p.category1, p.name, p.sourceTitle].join(" ")) : 0;
    if (!sev || !geometry) return [];
    const [lon, lat] = middle(geometry);
    const what = p.cap?.event || p.category2 || "Emergency";
    return [
      warning({
        id: "vic:" + p.id,
        src: "VicEmergency",
        cat: hazard(what),
        sev,
        title: `${what} ${NAME[sev]}`,
        place: `${cut(p.location || "", 120)}, Victoria, Australia`,
        lon,
        lat,
        cc: "AU",
        time: Date.parse(p.updated),
        url: "https://emergency.vic.gov.au/respond/",
        facts: [["Level", NAME[sev]], p.action && ["What to do", p.action]].filter(Boolean),
      }),
    ];
  });
}
/** Western Australia. Chemical and smoke warnings have no level of their own there, so one that says to act now counts as the middle one. */
async function westernAustralia() {
  const d = await getJSON("https://api.emergency.wa.gov.au/v1/warnings");
  return d.warnings.flatMap(w => {
    const type = String(w["warning-type"] || w.name || "");
    const sev = level(type) || (/hazmat/i.test(type) && /immediate/i.test(w["cap-urgency"]) ? 2 : 0);
    const at = w.location;
    if (!sev || !Number.isFinite(at?.latitude) || !Number.isFinite(at?.longitude)) return [];
    const what = type.replace(/\s*(general warning|emergency warning|watch and act|advice)$/i, "") || "Emergency";
    return [
      warning({
        id: "dfes:" + w.id,
        src: "Emergency WA",
        cat: hazard(type),
        sev,
        title: level(type) ? `${what} ${NAME[sev]}` : `${what.replace(/hazmat/i, "Dangerous substance")} warning`,
        place: `${at.value || "Western Australia"}, Australia`,
        lon: at.longitude,
        lat: at.latitude,
        cc: "AU",
        time: Date.parse(w["published-date-time"]),
        url: "https://www.emergency.wa.gov.au",
        note: cut(plainText(w["alert-line"]), 300),
        facts: [level(type) ? ["Level", NAME[sev]] : ["Urgency", upper(String(w["cap-urgency"]).toLowerCase())]],
      }),
    ];
  });
}

/** New Zealand volcanoes at alert level 2 (unrest) or higher. 3 to 5 mean an eruption. */
async function newZealand() {
  const d = await getJSON("https://api.geonet.org.nz/volcano/val");
  return d.features.flatMap(({ geometry, properties: p }) =>
    p.level >= 2
      ? [
          {
            id: "geonet:" + p.volcanoID,
            src: "GeoNet, New Zealand",
            cat: "volcano",
            sev: p.level >= 4 ? 3 : p.level === 3 ? 2 : 1,
            title: `${p.volcanoTitle}: ${p.level > 2 ? "eruption" : "volcanic unrest"}, alert level ${p.level}`,
            place: "New Zealand",
            lon: geometry.coordinates[0],
            lat: geometry.coordinates[1],
            cc: "NZ",
            time: Date.now(),
            ongoing: true,
            url: "https://www.geonet.org.nz/volcano",
            facts: [
              ["Alert level", `${p.level} of 5`],
              ["Activity", p.activity],
              ["Flight colour code", p.acc],
            ],
          },
        ]
      : [],
  );
}

/** One feed per service, so one that fails doesn't take the others with it. every is in seconds. */
export const NATIONAL = [
  { id: "br", name: "Brazil: weather warnings", every: 1200, run: brazil },
  { id: "jp", name: "Japan: weather warnings", every: 900, run: japan },
  { id: "hk", name: "Hong Kong: warning signals", every: 600, run: hongKong },
  { id: "nsw", name: "New South Wales: bushfires", every: 600, run: newSouthWales },
  { id: "vic", name: "Victoria: emergency warnings", every: 600, run: victoria },
  { id: "wa", name: "Western Australia: emergency warnings", every: 600, run: westernAustralia },
  { id: "nz", name: "New Zealand: volcanoes", every: 3600, run: newZealand },
];
