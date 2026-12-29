// Every number used in the ratings, in one place. The "How ratings work" page reads these too, so what it says is always what the code does.

/** The most each part can add. A rating is these added up, stopping at 100. */
export const MAX = { conflict: 60, disaster: 30, internet: 20, home: 20, markets: 15, advice: 10, health: 8 };
export const LABEL = { conflict: "Conflict", disaster: "Disasters and accidents", internet: "Internet disruption", markets: "Prediction markets", health: "Disease", advice: "Official travel warnings", home: "Government pressure at home" };
export const RULES = {
  war: { 1: 36, 2: 20 },                                                      // 10,000 or more deaths this year or last, then 1,000 or more
  report: { conflict: { base: 2.5, place: 27 }, incident: { base: 1.5, place: 15 }, days: 3, fade: 2 },
  event: { 1: 1, 2: 9, 3: 22 }, fire: .3, drought: 4, quake: 5,               // small wildfires are common, droughts are slow, and weak earthquakes don't count
  warning: { 2: 2, 3: 8, share: 1 / 4, most: 5 },                             // US weather warnings: repeats add a quarter each, up to five zones in all
  disease: { 1: 2, 2: 6 }, internet: 6, market: 14, advice: [0, 2, 4, 7, 10],
  sign: { first: 4, more: 1, most: 7, days: 14 },
};
const DAY = 864e5;
/** How much a report still counts for after some days. */
export const fade = days => days >= RULES.report.days ? 0 : Math.exp(-days / RULES.report.fade);
/** Points for one report of fighting or an accident. Ten times the deaths adds a similar step each time, not ten times the points. */
export const reportPoints = (kind, deaths = 0, age = 0) => (RULES.report[kind].base + 2 * Math.log2(1 + deaths)) * fade(age / DAY);
/** Points for one warning sign, from how many reports or policies show it. */
export const signPoints = n => n > 0 ? Math.min(RULES.sign.most, RULES.sign.first + RULES.sign.more * (Math.max(1, n) - 1)) : 0;
/** Points for a region's deaths over a year: 10 is nothing much, 100 is half way, 1,000 or more is the most, as for a country at war. */
export const tollPoints = n => Math.min(RULES.war[1], Math.max(0, RULES.war[1] / 2 * (Math.log10(Math.max(1, n)) - 1)));
