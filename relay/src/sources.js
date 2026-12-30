// What the relay may read, and nothing else. A visitor can only pick a group by name, never an address.
import { headlines, warnings, tsunamis } from "./read.js";

const MINUTE = 6e4;
const news = (id, url) => ({ id, url, read: t => headlines(t, new URL(url).hostname) });

// Countries whose warnings a web page can't read by itself. The site reads ten others directly from their own services.
export const METEOALARM = {
  andorra: "AD",
  belgium: "BE",
  "bosnia-herzegovina": "BA",
  bulgaria: "BG",
  croatia: "HR",
  cyprus: "CY",
  czechia: "CZ",
  denmark: "DK",
  estonia: "EE",
  finland: "FI",
  france: "FR",
  greece: "GR",
  hungary: "HU",
  iceland: "IS",
  israel: "IL",
  latvia: "LV",
  lithuania: "LT",
  luxembourg: "LU",
  malta: "MT",
  moldova: "MD",
  montenegro: "ME",
  "republic-of-north-macedonia": "MK",
  romania: "RO",
  serbia: "RS",
  slovakia: "SK",
  slovenia: "SI",
  spain: "ES",
  switzerland: "CH",
  ukraine: "UA",
  "united-kingdom": "GB",
};

/** Each group is fetched together and served as one reply. every: how old a copy may get before a new one is fetched. keep: how long a copy may stand in for a source that stopped answering. Up to 50 sources each, which is Cloudflare's limit on the free plan. */
export const GROUPS = {
  news: {
    every: 10 * MINUTE,
    keep: 24 * 60 * MINUTE,
    sources: [
      news("tamazuj", "https://www.radiotamazuj.org/en/rss"),
      news("garowe", "https://www.garoweonline.com/en/rss"),
      news("sudantribune", "https://sudantribune.com/feed/"),
      news("rnzpacific", "https://www.rnz.co.nz/rss/pacific.xml"),
      news("eurasianet", "https://eurasianet.org/rss"),
    ],
  },
  warnings: {
    every: 10 * MINUTE,
    keep: 2 * 60 * MINUTE,
    sources: Object.entries(METEOALARM).map(([name, cc]) => ({
      id: cc,
      url: `https://feeds.meteoalarm.org/api/v1/warnings/feeds-${name}`,
      read: (t, now) => warnings(t, now),
    })),
  },
  tsunami: {
    every: 3 * MINUTE,
    keep: 60 * MINUTE,
    sources: ["PAAQ", "PHEB"].map(id => ({
      id,
      url: `https://www.tsunami.gov/events/xml/${id}Atom.xml`,
      read: (t, now) => tsunamis(t, now),
    })),
  },
};
