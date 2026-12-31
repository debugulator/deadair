// What the map and its menus offer: event types, layers, shading, ready-made views and watchlists.
// Map symbols. d is an SVG path on a 24 by 24 grid; fill draws it solid, otherwise it's a line.
export const CATS = {
  conflict: {
    name: "Conflict and attacks",
    fill: 1,
    d: "M12 1l2.4 6.3L20 3.9l-2.6 5.7 6 2.4-6 2.4L20 20.1l-5.6-3.4L12 23l-2.4-6.3L4 20.1l2.6-5.7L.6 12l6-2.4L4 3.9l5.6 3.4z",
  },
  incident: { name: "Accidents and explosions", d: "M12 3.5 22 20.5H2zM12 10v4.6M12 17.2v.6" },
  quake: { name: "Earthquakes", d: "M1.5 12H6l2.4-7 4 14.5 3-11 2 3.5H22.5" },
  storm: {
    name: "Tropical storms",
    d: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M8.5 11.5C8 6 13 2.5 19.5 3.5M15.5 12.5C16 18 11 21.5 4.5 20.5",
  },
  weather: { name: "Severe weather warnings", fill: 1, d: "M13.5 1.5 4.5 14h6.2L9 22.5 19.5 9.5h-6.7z" },
  flood: {
    name: "Floods, landslides and avalanches",
    d: "M2 8.5c3.3-3.4 5.5 2.6 10 0s6.7 2.4 10 0M2 15.5c3.3-3.4 5.5 2.6 10 0s6.7 2.4 10 0",
  },
  fire: {
    name: "Wildfires",
    fill: 1,
    d: "M12.5 1.5c.6 4.5 6 6.9 6 13a6.5 6.5 0 0 1-13 0c0-3.4 2-5 2.5-7.5 1.7 1 2.6 2.3 2.8 4 1.5-2.5 2.2-5.5 1.7-9.5z",
  },
  volcano: { name: "Volcanoes", d: "M2 21 8.5 10.5h7L22 21zM12 2.5v4M7 3.5l1.5 3.2M17 3.5l-1.5 3.2" },
  heat: {
    name: "Heat waves",
    d: "M14 14.2V5a2.5 2.5 0 0 0-5 0v9.2a4.5 4.5 0 1 0 5 0M11.5 9v8M17.5 5H21M17.5 8.5H20M17.5 12H21",
  },
  drought: {
    name: "Droughts",
    d: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2 2M17.4 17.4l2 2M19.4 4.6l-2 2M6.6 17.4l-2 2",
  },
  health: { name: "Disease outbreaks", fill: 1, d: "M9 2.5h6V9h6.5v6H15v6.5H9V15H2.5V9H9z" },
};

export const SEV = {
  1: { name: "Watch", color: "#dccf9f" },
  2: { name: "Serious", color: "#ff9d3d" },
  3: { name: "Severe", color: "#ff5252" },
};

export const SECTIONS = {
  digest: { name: "Digest", mark: "split-d" }, // shown as a drawing from the page's sprite, without its name
  overview: {
    name: "Overview",
    icon: "M3.5 6.8 9 4.2l6 2.6 5.5-2.6v13L15 19.8l-6-2.6-5.5 2.6zM9 4.2v13M15 6.8v13",
  },
  countries: {
    name: "Countries",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 2.5 3.5 6 3.5 9s-.5 6.5-3.5 9c-3-2.5-3.5-6-3.5-9S9 5.5 12 3",
  },
  feed: { name: "News", icon: "M4 6h16M4 12h16M4 18h10" },
  network: {
    name: "Network",
    icon: "M12 19.5h.01M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 14 0M2 8.5a15 15 0 0 1 20 0",
  },
  links: {
    name: "Links",
    icon: "M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8.4 6.7l7.2 1.6M6.7 8.5 8.4 15.6M16.3 10.9l-5.6 5.3",
  },
  cases: { name: "Case file", icon: "M3.5 7.5V19h17V7.5zM8.5 7.5V5h7v2.5M3.5 12.5h17" },
};

// Map layers. on: shown the first time someone visits.
export const LAYERS = {
  events: { name: "Events", on: 1 },
  quiet: { name: "Quiet spots", on: 1 },
  links: { name: "Who's acting against whom", on: 1 },
  chokes: { name: "Shipping chokepoints" },
  plants: { name: "Nuclear power plants" },
  pops: { name: "Cloudflare locations" },
  regions: { name: "Cloud regions" },
  places: { name: "Place names", on: 1 },
  waters: { name: "Seas and lakes", on: 1 },
  radar: { name: "Rain radar" },
  heat: { name: "Heat seen from space" },
  lights: { name: "City lights at night" },
  photo: { name: "Satellite photo" },
};

export const SHADES = {
  risk: "Risk rating",
  advice: "Official travel warnings",
  activity: "Government actions abroad",
  home: "Government pressure at home",
  net: "Internet disruption",
  wars: "Deadliest conflicts",
  none: "No shading",
};
/** Shadings that can also be worked out for states and provinces. */

export const REGIONAL = ["risk", "net", "wars"];

export const PRESETS = {
  Security: {
    cats: ["conflict", "incident"],
    layers: ["events", "quiet", "links", "chokes", "places", "waters"],
    shade: "risk",
  },
  Disasters: {
    cats: ["incident", "quake", "storm", "weather", "flood", "fire", "volcano", "heat", "drought", "health"],
    layers: ["events", "radar", "plants", "places", "waters"],
    shade: "none",
  },
  Network: { cats: [], layers: ["quiet", "pops", "regions", "places", "waters"], shade: "net" },
  Everything: {
    cats: Object.keys(CATS),
    layers: ["events", "quiet", "links", "chokes", "plants", "pops", "regions", "places", "waters"],
    shade: "risk",
  },
};

// Starting points for a watchlist. The lists belong to the bodies named, not to this site.
export const WATCHSETS = [
  {
    name: "Named as main state threats by US intelligence",
    cc: ["CN", "RU", "IR", "KP"],
    source: "2026 Annual Threat Assessment, US Office of the Director of National Intelligence",
    url: "https://www.dni.gov/index.php/newsroom/press-releases/press-releases-2026/4142-pr-03-26",
  },
  {
    name: "US list of state sponsors of terrorism",
    cc: ["CU", "IR", "KP"],
    source: "US State Department, as of November 2026",
    url: "https://en.wikipedia.org/wiki/US-designated_state_sponsors_of_terrorism",
  },
];

// Narrow waterways that much of the world's trade and oil passes through: name, longitude, latitude, words markets use.
export const CHOKES = [
  ["Strait of Hormuz", 56.4, 26.6, "hormuz"],
  ["Bab el-Mandeb", 43.3, 12.6, "bab el-mandeb"],
  ["Suez Canal", 32.35, 30.5, "suez"],
  ["Turkish Straits", 29.05, 41.1, "bosphorus|turkish straits"],
  ["Taiwan Strait", 119.5, 24.5, "blockade taiwan|taiwan strait"],
  ["Strait of Malacca", 101.3, 2.7, "malacca"],
  ["Panama Canal", -79.7, 9.1, "panama canal"],
  ["Danish Straits", 11, 55.6, "danish straits"],
  ["Strait of Gibraltar", -5.6, 35.95, "gibraltar"],
].map(([name, lon, lat, words]) => ({ id: "choke:" + name, name, lon, lat, re: new RegExp(words, "i") }));
