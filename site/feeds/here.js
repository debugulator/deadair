// What only matters for one place: its forecast, the warnings in force there, and small earthquakes nearby. Asked for only while someone is looking at "Near you".
// The place is rounded to about a mile before any of these services see it.
import { STATES } from "../config.js";
import { D, emit } from "../core/state.js";
import { DAY, HOUR as H } from "../core/time.js";
import { km, holds } from "../core/geo.js";
import { areasNear } from "../core/areas.js";
import { cut } from "../core/text.js";
import { getJSON, utc } from "./http.js";
import { middle } from "./hazards.js";
import { loadRegional } from "./local.js";

const NWS = "https://api.weather.gov/";
const AMERICAN = new Set(["US", "PR", "GU", "VI", "AS", "MP"]);
export const american = cc => AMERICAN.has(cc);
const LEVEL = { Extreme: 3, Severe: 2 };

/** The hour of the day somewhere, as milliseconds since midnight. */
function clock(t, tz) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(t)
      .map(x => [x.type, +x.value]),
  );
  return p.hour * H + p.minute * 6e4 + p.second * 1e3;
}
/** The next two days as four halves, day from 6 AM and night from 6 PM, starting with the one we're in. */
export function halves(now, tz) {
  const start = Math.round((now - ((clock(now, tz) + 6 * H) % (12 * H))) / 6e4) * 6e4;
  return [0, 1, 2, 3].map(i => {
    const from = start + i * 12 * H;
    const day = clock(from + 6e4, tz) < 12 * H;
    const name = new Date(from).toLocaleDateString("en-US", { weekday: "short", timeZone: tz });
    return { from, to: from + 12 * H, day, name: i ? (day ? name : name + " night") : day ? "Today" : "Tonight" };
  });
}
const falls = s =>
  /thunder/i.test(s) ? "Storms" : /snow|flurr/i.test(s) ? "Snow" : /sleet|ice|freezing/i.test(s) ? "Ice" : "Rain";
/** The US forecast, put into those halves. */
export const american4 = (periods, parts) =>
  parts.map(h => {
    const p = periods.find(x => {
      const end = Date.parse(x.endTime);
      return end > h.from && end <= h.to + 6e4;
    });
    if (!p) return h;
    const chance = p.probabilityOfPrecipitation?.value ?? 0;
    const sky = String(p.shortForecast)
      .split(/ then /i)[0]
      .toLowerCase();
    return {
      ...h,
      sky: chance >= 15 ? `${falls(p.shortForecast)} ${chance}%` : sky[0].toUpperCase() + sky.slice(1),
      temp: `${p.isDaytime ? "High" : "Low"} ${p.temperature}°`,
    };
  });
const SKY = [
  [/thunder/, "Thunderstorms"],
  [/heavysnow/, "Heavy snow"],
  [/snow/, "Snow"],
  [/sleet/, "Sleet"],
  [/heavyrain/, "Heavy rain"],
  [/rain/, "Rain"],
  [/fog/, "Fog"],
  [/^cloudy/, "Cloudy"],
  [/partlycloudy/, "Partly cloudy"],
  [/clearsky|fair/, "Mostly clear"],
];
/** The Norwegian Meteorological Institute's forecast covers the whole world. The worst weather in each half is what it's called. */
export const world4 = (series, parts) =>
  parts.map(h => {
    const l = series.filter(x => Date.parse(x.time) >= h.from && Date.parse(x.time) < h.to);
    const temps = l.map(x => x.data.instant.details.air_temperature).filter(Number.isFinite);
    const codes = l.map(x => (x.data.next_1_hours || x.data.next_6_hours)?.summary.symbol_code).filter(Boolean);
    if (!temps.length) return h;
    const rank = codes.map(c => SKY.findIndex(([re]) => re.test(c))).filter(i => i >= 0);
    return {
      ...h,
      sky: rank.length ? SKY[Math.min(...rank)][1] : "",
      temp: `${h.day ? "High" : "Low"} ${Math.round(h.day ? Math.max(...temps) : Math.min(...temps))}°C`,
    };
  });

const spots = new Map(); // the office and forecast address for a spot never change
async function spot(place) {
  const k = `${place.lat},${place.lon}`;
  if (!spots.has(k)) spots.set(k, (await getJSON(`${NWS}points/${k}`)).properties);
  return spots.get(k);
}
const CODE = Object.fromEntries(STATES.US.split("|").map(s => [s.slice(3), s.slice(0, 2)]));
/** Warnings for the exact spot, then others from the same local forecast office, which covers roughly 100 miles around. */
async function americanWarnings(place, p) {
  const states = new Set([p.relativeLocation?.properties.state, ...areasNear(place, 60, "US").map(a => CODE[a.name])]);
  const [own, near] = await Promise.all([
    getJSON(`${NWS}alerts/active?point=${place.lat},${place.lon}`),
    getJSON(`${NWS}alerts/active?area=${[...states].filter(Boolean).join(",")}`),
  ]);
  const mine = new Set(own.features.map(f => f.properties.id));
  const office = f => String(f.properties.parameters?.AWIPSidentifier?.[0] || "").endsWith(p.cwa);
  return [...own.features, ...near.features.filter(f => !mine.has(f.properties.id) && office(f))].map(
    ({ properties: a }) => ({
      id: a.id,
      title: a.event,
      where: String(a.areaDesc || "")
        .split(/;\s*/)
        .map(s => s.replace(/, [A-Z]{2}$/, "")),
      sev: LEVEL[a.severity] || 1,
      from: utc(a.onset || a.effective || a.sent),
      until: utc(a.ends || a.expires),
      here: mine.has(a.id),
      url: "https://www.weather.gov/alerts",
    }),
  );
}
async function canadianWarnings(place) {
  const dy = 1.3;
  const dx = dy / Math.cos((place.lat * Math.PI) / 180);
  const box = [place.lon - dx, place.lat - dy, place.lon + dx, place.lat + dy].map(n => n.toFixed(2)).join(",");
  const d = await getJSON(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=200&bbox=${box}`);
  return (d.features || []).flatMap(f => {
    const p = f.properties;
    const until = Date.parse(p.event_end_datetime || p.expiration_datetime);
    if (!f.geometry || p.status_en === "ended" || until < Date.now()) return [];
    const here = holds(f.geometry, place.lon, place.lat);
    const [lon, lat] = middle(f.geometry);
    if (!here && km(place, { lon, lat }) > 160) return [];
    const name = String(p.alert_name_en || "weather warning");
    return {
      id: f.id,
      title: name[0].toUpperCase() + name.slice(1),
      where: [String(p.feature_name_en)],
      sev: { red: 3, orange: 2 }[p.risk_colour_en] || 1,
      from: Date.parse(p.publication_datetime),
      until,
      here,
      url: "https://weather.gc.ca/warnings/index_e.html",
    };
  });
}
/** Several zones under the same warning become one line. The ones that cover the place come first, then the gravest. */
export function tidy(list, now = Date.now()) {
  const by = new Map();
  for (const w of list) {
    if (!(w.until > now)) continue;
    const k = w.title + w.here;
    const o = by.get(k);
    if (!o) by.set(k, { ...w, where: [...w.where] });
    else {
      o.where.push(...w.where.filter(x => !o.where.includes(x)));
      o.until = Math.max(o.until, w.until);
      o.from = Math.min(o.from, w.from);
      o.sev = Math.max(o.sev, w.sev);
    }
  }
  return [...by.values()].sort((a, b) => b.here - a.here || b.sev - a.sev || a.until - b.until);
}
async function quakes(place) {
  const since = new Date(Date.now() - 7 * DAY).toISOString().slice(0, 19);
  const d = await getJSON(
    `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${place.lat}&longitude=${place.lon}&maxradiuskm=160&minmagnitude=1.5&orderby=time&limit=100&starttime=${since}`,
  );
  return d.features
    .filter(f => f.properties.type === "earthquake")
    .map(f => ({
      mag: f.properties.mag,
      time: f.properties.time,
      place: cut(String(f.properties.place || ""), 120),
      url: f.properties.url,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
    }));
}

/** Everything for one place. A part that can't be read is null, so the page can say so. */
async function look(place) {
  await loadRegional().catch(() => {}); // borders tell which state it's in, and which are next door
  const us = american(place.cc);
  const p = us ? await spot(place).catch(() => null) : null;
  const tz = p?.timeZone;
  const parts = halves(Date.now(), tz);
  const forecast = async () =>
    us
      ? american4((await getJSON(p.forecast)).properties.periods, parts)
      : world4(
          (
            await getJSON(
              `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${place.lat}&lon=${place.lon}`,
            )
          ).properties.timeseries,
          parts,
        );
  const warnings = async () =>
    us ? americanWarnings(place, p) : place.cc === "CA" ? canadianWarnings(place) : undefined;
  const [f, w, q] = (await Promise.allSettled([forecast(), warnings(), quakes(place)])).map(x =>
    x.status === "fulfilled" ? x.value : null,
  );
  return {
    tz,
    parts: f || parts,
    forecast: !!f,
    warnings: w && tidy(w),
    quakes: q,
    city: p?.relativeLocation?.properties.city,
  };
}
const FRESH = 10 * 6e4;
/** Keep what's known about a place up to date while it's on screen. */
export function visit(place) {
  const key = `${place.lat},${place.lon}`;
  const was = D.here;
  if (was?.key === key && (was.busy || Date.now() - was.at < (was.failed ? 6e4 : FRESH))) return;
  const now = { ...(was?.key === key && was), key, at: Date.now(), busy: true, failed: false };
  D.here = now;
  look(place)
    .then(
      data => Object.assign(now, { data }),
      e => {
        now.failed = true;
        console.debug("here", e);
      },
    )
    .finally(() => {
      now.busy = false;
      emit("data");
    });
}
/** Ask the browser where it is, to about a mile. */
export const locate = () =>
  new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error("This browser can't share a location. Choose a town instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => ok({ lat: +c.latitude.toFixed(2), lon: +c.longitude.toFixed(2) }),
      e =>
        no(
          new Error(
            e.code === 1
              ? "Your browser didn't share your location. You can allow it in the browser's settings, or choose a town."
              : "Your location couldn't be found. Try again, or choose a town.",
          ),
        ),
      { maximumAge: FRESH, timeout: 15000 },
    );
  });
