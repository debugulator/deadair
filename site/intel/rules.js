// Every number used in the ratings, in one place. The "How ratings work" page reads these too, so what it says is always what the code does.

/** The most each part can add. A rating is these added up, stopping at 100. */
export const MAX = { conflict: 60, disaster: 30, internet: 20, home: 20, markets: 15, advice: 10, health: 8 };
export const LABEL = { conflict: "Conflict", disaster: "Disasters and accidents", internet: "Internet disruption", markets: "Prediction markets", health: "Disease", advice: "Official travel warnings", home: "Government pressure at home" };
export const RULES = {
  war: { 1: 36, 2: 20 },                                                      // 10,000 or more deaths this year or last, then 1,000 or more
  // Events in the news. base is how grave that type is before counting deaths. grave and above is marked serious on the map.
  kinds: {
    foreign: { base: 20, name: "Attack by another country" }, seize: { base: 20, name: "Coup, invasion or ground offensive", short: "Coup, invasion or offensive" },
    strike: { base: 6, name: "Airstrike, missile, drone or bomb attack", short: "Airstrike or bombing" }, armed: { base: 4, name: "Shooting, raid, clashes or kidnapping", short: "Shooting or clashes" },
    tension: { base: 2, name: "Military incident or threat, with no attack", short: "Military incident or threat" },
    blast: { base: 3, name: "Explosion, plane crash, collapse or other major accident", short: "Major accident" }, emergency: { base: 3, name: "State of emergency" }, crash: { base: 1.5, name: "Other accident", short: "Accident" }, natural: { base: 1.5, name: "Natural disaster in the news", short: "Natural disaster" },
  },
  grave: 15, wide: 1.5,                                                       // spread over several cities or regions
  support: [.6, .8, 1],                                                       // share of the points with one source, two, and three or more
  fade: { full: 1, half: 1.5, days: 5 }, days: 3,                             // events in the news fade; ones from agencies count for three days or while they last
  event: { 1: 1, 2: 9, 3: 22 }, fire: .3, drought: 4, quake: 5,               // small wildfires are common, droughts are slow, and weak earthquakes don't count
  warning: { 2: 2, 3: 8, share: 1 / 4, most: 5 },                             // US weather warnings: repeats add a quarter each, up to five zones in all
  declared: { state: 15, local: 5, nation: 2, most: 5 },                      // an emergency in force: for that state, for a town in it, and for the country, counting up to five
  disease: { 1: 2, 2: 6 }, internet: 6, market: 14, advice: [0, 2, 4, 7, 10], stale: 14,
  sign: { first: 4, more: 1, most: 7, days: 14 },
};
/** How much an event in the news still counts for after some days: in full at first, then halving. */
export const fade = days => days >= RULES.fade.days ? 0 : .5 ** (Math.max(0, days - RULES.fade.full) / RULES.fade.half);
/** Points that deaths add. Ten times the deaths adds a similar step each time, not ten times the points. */
export const deathPoints = n => 2 * Math.log2(1 + n);
/** Points for one warning sign, from how many reports or policies show it. */
export const signPoints = n => n > 0 ? Math.min(RULES.sign.most, RULES.sign.first + RULES.sign.more * (Math.max(1, n) - 1)) : 0;
/** Points for a region's deaths over a year: 10 is nothing much, 100 is half way, 1,000 or more is the most, as for a country at war. */
export const tollPoints = n => Math.min(RULES.war[1], Math.max(0, RULES.war[1] / 2 * (Math.log10(Math.max(1, n)) - 1)));
