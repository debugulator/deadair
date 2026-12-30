// Turns what each source sends into a short list of plain facts. Everything here is treated as untrusted: wrong shapes are skipped, and text is cut to length.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = s =>
  s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (all, hex, dec, name) => {
    if (name) return NAMED[name.toLowerCase()];
    const n = hex ? parseInt(hex, 16) : +dec;
    return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : "";
  });
const text = (s, max) =>
  decode(decode(String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
/** What's inside the first tag of this name. */
const tag = (xml, name) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
const parts = (xml, name) => xml.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, "gi")) || [];

/** Headlines from an RSS feed: {t: title, u: link, d: time}. Links have to lead to the newsroom's own site. day is set when the feed gives a date without a time. */
export function headlines(xml, host) {
  const own = host.replace(/^www\./, "");
  return parts(xml, "item")
    .slice(0, 40)
    .flatMap(item => {
      const t = text(tag(item, "title"), 300);
      const link = text(tag(item, "link"), 500);
      const date = text(tag(item, "pubDate"), 40);
      const d = Date.parse(date);
      if (!t || !Number.isFinite(d) || !URL.canParse(link)) return [];
      const u = new URL(link);
      if (u.protocol !== "https:" || !("." + u.hostname).endsWith("." + own)) return [];
      return [{ t, u: u.href, d, ...(!/\d:\d\d/.test(date) && { day: 1 }) }];
    });
}

const KIND = {
  1: "wind",
  2: "snow or ice",
  3: "thunderstorm",
  4: "fog",
  5: "heat",
  6: "cold",
  7: "coastal",
  8: "forest fire",
  9: "avalanche",
  10: "rain",
  12: "flood",
  13: "rain and flood",
};
const first = (info, name) => parseInt(info.parameter?.find?.(p => p?.valueName === name)?.value, 10) || 0;
/** Orange and red warnings from MeteoAlarm, one per kind and level: {k: kind, sev: 2 orange or 3 red, areas, more: areas left out, from, until}. */
export function warnings(json, now) {
  const sets = new Map();
  for (const { alert } of JSON.parse(json).warnings) {
    if (alert?.status !== "Actual" || alert.msgType === "Cancel" || !Array.isArray(alert.info)) continue;
    const info = alert.info.find(i => /^en/i.test(i?.language)) || alert.info[0];
    if (!info || info.responseType?.includes?.("AllClear")) continue;
    const level = first(info, "awareness_level");
    const from = Date.parse(info.onset || info.effective || alert.sent);
    const until = Date.parse(info.expires);
    if (level < 3 || level > 4 || !(until > now) || !Number.isFinite(from)) continue;
    const k = KIND[first(info, "awareness_type")] || "weather";
    const key = `${level}|${k}`;
    const set = sets.get(key) || { k, sev: level - 1, names: new Set(), from, until };
    for (const a of info.area || []) if (a?.areaDesc) set.names.add(text(a.areaDesc, 80));
    set.from = Math.min(set.from, from);
    set.until = Math.max(set.until, until);
    sets.set(key, set);
  }
  return [...sets.values()].map(({ names, ...w }) => ({
    ...w,
    areas: [...names].slice(0, 30),
    more: Math.max(0, names.size - 30),
  }));
}

/** Tsunami warnings, advisories and watches in force: {level, place, lat, lon, d}. "Information" means that no tsunami is expected, so it's left out. */
export function tsunamis(xml, now) {
  return parts(xml, "entry").flatMap(e => {
    const level = text(tag(e, "summary"), 2000).match(/Category:\s*(Warning|Advisory|Watch)\b/i)?.[1];
    const d = Date.parse(text(tag(e, "updated"), 40));
    const lat = parseFloat(text(tag(e, "geo:lat"), 20));
    const lon = parseFloat(text(tag(e, "geo:long"), 20));
    if (!level || !(now - d < 864e5) || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return [];
    return [
      { level: level[0].toUpperCase() + level.slice(1).toLowerCase(), place: text(tag(e, "title"), 120), lat, lon, d },
    ];
  });
}
