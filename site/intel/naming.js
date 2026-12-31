// What an event is called. The name comes from the words its reports use, so it never says more than they do.
import { ahead } from "../core/happened.js";
import { actor } from "./relations.js";
import { RULES } from "./rules.js";

const CRASHES = [
  [
    "Plane crash",
    /\b(plane|jet|airliner|aircraft|embraer|boeing|airbus|cessna)\b.{0,60}\bcrash|\bcrash\w*\b.{0,40}\b(plane|jet|airliner|aircraft)\b/i,
  ],
  ["Helicopter crash", /\bhelicopter\b/i],
  ["Train crash", /\b(derail\w*|train\b.{0,40}\b(crash|collision|collid))/i],
  [
    "Boat accident",
    /\b(capsiz\w*|shipwreck|(?:boat|ferry|ship|vessel|trawler)\b.{0,60}\b(?:crash|collid|sink|sank|sunk|strikes rocks|hits)\w*)\b/i,
  ],
  ["Road crash", /\b(crash\w*|collisions?|collid\w*|overturn\w*|plunges?|ramming)\b/i],
];
// The first name that at least half of the reports fit is used.
const WORDS = {
  strike: [
    ["Airstrike", /\b(air ?strikes?|air raids?|warplanes?|fighter jets?)\b/i],
    ["Missile attack", /\b(missiles?|rockets?)\b/i],
    ["Drone attack", /\bdrones?\b/i],
    ["Shelling", /\b(shelling|shelled|shells|artillery|mortar)\b/i],
    ["Bombing", /\b(bomb\w*|detonat\w*)\b/i],
  ],
  armed: [
    ["Shooting", /\b(shooting|shot|gunm[ae]n|gunfire|open(?:s|ed)? fire)\b/i],
    ["Stabbing", /\bstabb\w*\b/i],
    ["Clashes", /\b(clash\w*|fighting|battles?|combat|skirmish\w*)\b/i],
    ["Ambush", /\bambush\w*\b/i],
    ["Kidnapping", /\b(abduct\w*|kidnap\w*|hostages?)\b/i],
    ["Raid", /\braid\w*\b/i],
  ],
  seize: [
    ["Coup", /\b(coup|junta)\b/i],
    ["Invasion", /\b(invasion|invad\w+)\b/i],
    ["Ground offensive", /\b(offensive|assault)\b/i],
  ],
  tension: [
    ["Bomb threat", /\bbomb threat\b/i],
    ["Interception", /\b(intercept\w*|shoots? down|shot down|downs|downed)\b/i],
    ["Airspace violation", /\b(airspace\b.{0,40}\bviolat\w*|violat\w*\b.{0,40}\bairspace|strayed|crossed into)\b/i],
    ["Protests", /\b(protest\w*|rall(?:y|ies)|demonstrat\w*)\b/i],
    ["Arrests", /\b(arrest\w*|detain\w*)\b/i],
    ["Sea mines", /\b(?:naval|sea) mines?\b/i],
    ["Troop movements", /\b(deploy\w*|sending \d+ troops)\b/i],
  ],
  blast: [
    ...CRASHES.slice(0, 4),
    ["Crowd crush", /\b(stampede|crowd crush)\b/i],
    ["Explosion", /\b(explosions?|explod\w+|blast)\b/i],
    ["Collapse", /\bcollaps\w+\b/i],
    ["Chemical leak", /\bchemical\b/i],
  ],
  crash: [
    ["Avalanche", /\bavalanches?\b/i],
    ["Landslide", /\b(landslides?|mudslides?|rockslides?)\b/i],
    ["Disease outbreak", /\b(ebola|cholera|outbreak|virus|epidemic)\b/i],
    ["Lightning strike", /\blightning\b/i],
    ["Storm", /\b(storms?|tornado(?:es)?|hurricane|typhoon|cyclone|blizzard)\b/i],
    ["Flooding", /\b(flood\w*|river levels)\b/i],
    ["Fire", /\b(fires?|blaze|burned)\b/i],
    ...CRASHES,
    ["Evacuation", /\bevacuat\w+\b/i],
  ],
  natural: [
    ["Avalanche", /\bavalanches?\b/i],
    ["Landslide", /\b(landslides?|mudslides?|rockslides?)\b/i],
    ["Tornado", /\btornado(?:es)?\b/i],
    ["Tsunami", /\btsunami\b/i],
    ["Famine", /\bfamine\b/i],
  ],
};
const NATURAL = {
  quake: "Earthquake",
  flood: "Flooding",
  fire: "Fire",
  storm: "Storm",
  volcano: "Eruption",
  drought: "Drought",
  heat: "Heat wave",
};
const RISK = { flood: "Flood risk", storm: "Storm forecast", fire: "Fire risk" };

/** What to call an event of this type, from its reports. */
export function wording(items, type, cat) {
  const fits = re => items.filter(i => re.test(i.text)).length * 2 >= items.length;
  if (type === "natural" && RISK[cat] && items.every(i => ahead(i.text))) return RISK[cat];
  const word = WORDS[type]?.find(([, re]) => fits(re))?.[0];
  return word || (type === "natural" && NATURAL[cat]) || RULES.kinds[type].short || RULES.kinds[type].name;
}
const THE =
  /^(United (?:States|Kingdom|Arab Emirates)|Netherlands|Philippines|Democratic Republic .*|.* (?:Sea|Strip|Bank|Region|Republic|Islands|Coast)|(?:Strait|Gulf) of .*)$/;
const the = s => (THE.test(s) ? "the " + s : s);
/** A death toll in words. One that nobody but the people making a claim has given is worded as a claim. */
export const toll = d =>
  `${d.deaths.toLocaleString("en")} death${d.deaths === 1 ? "" : "s"}${d.unsure ? " claimed" : ""}`;
/** The event in words, such as "Missile attack in Kyiv, 4 deaths". When it rests on an accusation, it says so. */
export function naming(d, place, rough) {
  const spot = the(rough ? place : place.split(",")[0]);
  const who = d.by && actor(d.by)?.name;
  const dead = d.deaths ? `, ${toll(d)}` : "";
  return `${who ? `Attack ${d.claims ? "blamed on" : "by"} ${the(who)}` : d.word} in ${spot}${dead}`;
}
