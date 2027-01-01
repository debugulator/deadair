// What the news list shows by default. Hiding a real emergency is worse than showing a dull headline, so the first list below may never have a miss.
// Every headline here is one that a newsroom really posted, on 30 or 31 December 2026 unless it says otherwise. When a real emergency goes missing, add it to SHOW first, then fix the rule.
import fs from "node:fs";

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
await (await import("../site/core/geo.js")).loadGeo();
const { report, isNews, countsAsEvent } = await import("../site/core/text.js");
const { stories, relevant, soft } = await import("../site/intel/stories.js");

const now = Date.UTC(2026, 11, 31, 23);
/** Each line is a headline, or a country code and a headline for a local newsroom. */
const read = l => {
  const [, home, text] = l.match(/^(?:([A-Z]{2})\| )?(.+)$/);
  return report({ text, outlet: "X", url: text, time: now - 36e5, live: true, ...(home && { home, local: true }) });
};
const lines = s => s.trim().split("\n");

// People have died, are being told to leave, or an official warning is out.
const SHOW = lines(`
Pakistan says 45 militants, 23 soldiers killed in two separate clashes
A bus crash in Turkey has killed 23 people and injured 25, state media reports.
Around 60 people were likely to have been killed in an avalanche in Indian Kashmir, a top official said, as the heaviest snowfall in decades battered the region.
On the eve of a two-day New Year’s truce, a Ukrainian strike killed 23 people and injured 39 in Lgov, a Russian town near the Ukrainian border.
Russian attacks kill at least 2, injure 37 across Ukraine as US-monitored New Year's ceasefire begins.
Child killed, 2 other people injured in Kharkiv as Russia violates New Year's ceasefire.
BREAKING: Russia has violated the New Year ceasefire, killing a child in a drone strike on a civilian car in Kharkiv.
Update: Over 220 miners trapped underground amid Russian energy strikes on Kryvyi Rih.
Russia launched a massive attack on Kyiv ahead of the New Year truce, just hours after Zelensky warned of an impending strike.
Powerful explosions rock Kyiv as Russia launches a massive missile attack, hours after Zelensky warned of renewed strikes. Authorities urge residents to seek shelter.
Widespread power outages hit Odesa and the surrounding region as Ukraine braces for further Russian attacks ahead of the New Year ceasefire.
Israel strikes southern Lebanon hours after hitting a bus in northern Tripoli
Drone attack on Sudan near Ethiopia border kills cameraman
Magnitude 6 earthquake strikes off Indonesia's Java island
At least two dead in military aircraft crash in Ecuador
More than 100 miners are trapped underground in Ukraine without power after intense Russian strikes. The bombardment comes just hours before a U.S.-brokered New Year’s ceasefire and prisoner exchange is set to begin.
Russia attacked the eastern Ukrainian city of Kharkiv today, killing a teenager and injuring two others, the city’s mayor Ihor Terekhov said — hours into a pledged two-day pause in fighting.
Rwanda defies Trump peace deal by sending 2,700 troops into Congo, UN says
Iran says seven tankers caught fire after hitting naval mines in Hormuz
Explosion heard in Saudi capital after aerial threat alert
California has ordered evacuations and closed highways and popular tourist attractions as El Niño-powered storms batter the state.
Evacuation orders in effect for hundreds of L.A. fire survivors as major storm descends
Dangerous storm arrives in SoCal, triggering road closures, flash flood warnings
Los Angeles cancels new year parade after storm leaves thousands in California without power
Flood, avalanche warnings posted as California braces for year-end storms
Possible tornado spotted in California town as storms barrel on
Virginia governor declares state of emergency in response to escalating cyber threats and attacks
Resident suspected of causing deliberate blast in German building collapse - killing at least eight people
US military kills 2 in strike on alleged drug boat in Caribbean
A potentially dangerous storm is expected to bring heavy rain to California through New Year’s Day, with forecasters warning of significant flooding. More than a month’s worth of rainfall is possible across Southern California during that period.
Ukrainian President Volodymyr Zelensky said on Sunday that Kyiv had, for the first time, used a domestically built ballistic missile to strike a target inside Russia.
New Year ceasefire between Russia and Ukraine takes effect - after two sides exchange prisoners of war
Congo and Rwanda-backed rebels announce one-month pause in fighting in east
MZ| Mozambique: Nearly 6,000 displaced in Niassa after Christmas attacks
SS| 11 killed, five wounded in renewed clashes in Tonj East and Tonj South
SS| Grazing dispute leaves 11 dead in Warrap
SS| Fighting erupts in North Darfur’s Karnoi Locality
ET| Over 100 Civilians Killed in Drone Strikes and Armed Clashes Across Four Ethiopian Regions, Report Says
ET| Three Killed and Several Abducted in Armed Attacks in Oromia’s Guba Koricha and Habro Woredas
ET| Ethiopian Forces Deploy to Metema Yohannes as Residents Flee Heavy Border Clashes and Transport Fares Spike
CM| 12 Cameroon Soldiers Killed in Boko Haram, ISWAP Ambush on Lake Chad
AF| Five Pakistani Police Officers Killed in Gun Attack in Khyber Pakhtunkhwa
AF| At Least 34 Men Beheaded After Church Attack in Mozambique
AF| Gas Cylinder Explosion, Fire Kill Two, Injure Three in Afghanistan
PS| Israeli Army Kills Two, Another Dies of Wounds in Gaza
SD| One killed, seven injured in artillery shelling in Sudan’s Blue Nile state
EC| At least six killed as boat capsizes off the north coast; A search for survivors is continuing
EC| At least 17 die in Esmeraldas floods and landslides
AR| Over 20,000 people evacuated in massive floods in six provinces
SO| Kinshasa Flood Death Toll Rises to 123 as DR Congo Plans to Resettle Survivors
ZW| Meteorological Services Department warns of flash floods, thunderstorms from January 2
IN| Tangkhul student leaders among those killed in Kamjong ambush
IN| Thlangmoui Coal Mine Blast: East Jaintia Hills Administration Releases Names of Eight Deceased
ET| Following Arab League Condemnation, Sudan Mobilizes Troops Along Ethiopian Border as Thousands Flee
EC| Cyberattack paralyzes the Civil Registry and raises questions about security of personal data
Rio de Janeiro is experiencing a severe heat wave, causing power cuts across the city as it prepares for New Year's Eve celebrations.
Canadians are being urged to “avoid all travel” to Cuba as airlines are restricting their flights through the Cuban airspace following U.S. strikes on the island nation.
Bizarre loud explosions and flashing lights rock NYC neighborhood in the middle of the night
`);
// Made up, but each once got caught by a filter that was tried and dropped. Words such as contained, cancelled and parade aren't dull by themselves.
const NEVER = lines(`
Thousands evacuated as wildfire near Los Angeles is 0% contained
All flights cancelled as Typhoon Koto hits Taiwan
Hospitals cancel surgeries as blackout spreads across Spain
Israel strikes Beirut as Netanyahu vows to expand offensive
Russian missiles strike Odesa port, oil prices jump
Gunmen open fire at New Year parade in New Orleans, killing 14
`);
// Old cases, round-ups, talk and look-alikes. A few slipping through is no disaster, so this list has a limit instead.
const HIDE = lines(`
From the Iran war to the midterms, here are the 100 Associated Press stories you read most in 2026.
Mary Bell, who killed two boys in 1968 when she was 11, dies
The suicide of former Italian police chief Gianni De Gennaro has reignited debate over the 1992 car-bomb murder of Paolo Borsellino.
Trump has ordered strikes in eight nations in 2026, while Obama's busiest year was 2016, with seven.
President Trump signed a bill designating the site of the 1921 Tulsa massacre as a national monument.
Russian Foreign Minister Sergei Lavrov recalled Kremlin demands that NATO return to its 1997 borders, without Poland.
Drone attacks (37%) and strikes on the Crimean Bridge (25%) were among the main events of 2026 for Russians, according to a poll by the independent Levada Center.
The Democratic Socialists of America (DSA) has condemned President Donald Trump's military strikes against Cuba.
Israel killed one Palestinian every six hours in 2026, B’Tselem says
Cale Makar broke a tie with 6:18 left and the Colorado Avalanche beat the St. Louis Blues 5-3 on Tuesday night.
Why was JD Vance missing when Trump announced the Cuba strikes?
Two men plead guilty to conspiring to incite others to riot during 2019 Hong Kong protests
Seattle’s South Park neighborhood escaped major flooding this year, despite significant winter king tides.
The next pandemic is a matter of when, not if. Are we ready?
The actress plays a police investigator dealing with a hostage situation, a dying father and a nagging sister in this eight-part series.
Kowloon Tong MTR exits reopen after bomb disposal officers clear suspicious luggage
Fire Point CEO on Ukraine's new ballistic missiles
NG| Power Shifts, War And Historic Victories: 2026 In Perspective
CO| Colombia “applauds” US bombing of Cuba
SY| Syria condemns Israeli attacks on Daraa, Quneitra, urges UN to take action
ZW| Zimbabwe presidency defends failure to condemn US strikes on Cuba
UA| Low on missiles, Ukraine’s F-16 pilots shoot Russia’s down with guns—but two jets have a Norwegian secret
AF| More Than 150 Miners, Mostly Afghans, Killed in Pakistan’s Balochistan in 2026
`);
const LIMIT = 0; // how many of these may show

const wrong = [];
for (const t of [...SHOW, ...NEVER]) if (!isNews(read(t))) wrong.push("hidden, but it must show: " + t);
const slipped = HIDE.filter(t => isNews(read(t)));
if (slipped.length > LIMIT) wrong.push(...slipped.map(t => "shown, but it isn't news of an emergency: " + t));

const same = (got, want, why) => got === want || wrong.push(`${why}: got ${got}, expected ${want}`);
/* The two tests are different on purpose */
const outage = read("Internet blackout spreads across several countries after cable cut");
same(isNews(outage), true, "a power or internet cut with no place is news");
same(countsAsEvent(outage), false, "but it isn't an event for a rating");
const talk = read("World leaders condemn strikes on Cuba");
same(isNews(talk) || countsAsEvent(talk), false, "talk is neither");

/* Reactions are marked, never hidden for it. Only what happened may speak for a story. */
for (const [t, want] of [
  ["Nigeria recalls UN ambassador over reported remarks on US strikes on Cuba", true],
  ["Former cabinet minister Nick Minchin questions 9/11 terror attack on Pentagon", true],
  ["Gambia expresses deep concern over US military strikes on Cuba", true],
  [
    'Cuban President Miguel Diaz-Canel vowed Wednesday that his country will never "kneel" before the U.S. "empire," as Washington pressed for an end to the communist government in the wake of an airstrike on Havana.',
    true,
  ],
  ["Israel strikes Beirut as Netanyahu vows to expand offensive", false],
  ["Pakistan says 45 militants, 23 soldiers killed in two separate clashes", false],
])
  same(read(t).reaction, want, "reaction: " + t);
{
  const from = (outlet, h, text) => report({ text, outlet, url: outlet + h, time: now - h * 36e5, live: true });
  const [cuba] = stories(
    [
      from("Reuters", 1.3, "Nigeria recalls UN ambassador over reported remarks on US strikes on Cuba"),
      from("AP", 1, "From the Cuba strikes to the midterms, here are the 100 stories on Cuba you read most in 2026"),
      from("BBC", 9, "US fighter jets destroy drone facility in Havana, Cuba, in overnight strikes"),
      from("CNN", 2, "Cuba strikes: what happens next after US attack on Havana"),
      from("NPR", 3, "World leaders condemn US strikes on Havana, Cuba"),
    ],
    { now },
  );
  same(/fighter jets/.test(cuba?.title), true, "a story is led by what happened");
  const bell = ["Reuters", "The Guardian"].map((o, i) =>
    from(o, i + 1, "Mary Bell, who killed two boys in 1968 when she was 11, dies"),
  );
  same(
    stories(bell, { now }).some(s => s.urgent),
    false,
    "an old case isn't urgent",
  );
  same(
    relevant("Wildcats breed in English countryside for first time in more than a century", []),
    false,
    "trending: wildcats",
  );
  same(relevant("Trump Weighs New Round of Major Strikes Against Iran", []), true, "trending: strikes");
  same(soft("Commentary: what the strikes mean"), true, "opinion");
}
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.log(`All accuracy checks passed (${SHOW.length + NEVER.length} that must show, ${HIDE.length} that shouldn't)`);
