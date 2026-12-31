// Headlines that were once read wrongly, and what they should become. When a label on the site is wrong, add its sentence here first, then fix the rule.
import strict from "node:assert";
import fs from "node:fs";

// Every wrong label is listed, not only the first.
const wrong = [];
const soft =
  f =>
  (...a) => {
    try {
      f(...a);
    } catch (e) {
      wrong.push(`${a.at(-1)}\n    got ${JSON.stringify(a[0])}, expected ${a[1]}`);
    }
  };
const assert = { equal: soft(strict.equal), deepEqual: soft(strict.deepEqual), match: soft(strict.match) };

const site = new URL("../site/", import.meta.url);
globalThis.fetch = async u => Response.json(JSON.parse(fs.readFileSync(new URL(u, site))));
globalThis.localStorage = { getItem: () => null, setItem() {} };
await (await import("../site/core/geo.js")).loadGeo();
const { report } = await import("../site/core/text.js");
const { incidents, describe } = await import("../site/intel/incidents.js");
const { naming } = await import("../site/intel/naming.js");
const { link } = await import("../site/intel/relations.js");

const now = Date.UTC(2026, 11, 30, 1);
const say = (text, o) => report({ text, outlet: "X", time: now, live: true, ...o });
/** The events a list of headlines turns into, as the site would show them. */
const events = (...list) =>
  incidents(list.map(x => (typeof x === "string" ? say(x) : x))).map(i =>
    naming(describe(i.items, i.cat), i.place.name, i.place.rough),
  );
const log = (kind, text) => say(text, { kind, live: false, via: "Wikipedia" });

/* Mentions of violence that aren't news of an event */
for (const t of [
  "Thousands of people have rallied in European capitals against U.S. strikes on Havana, with crowds gathering in Paris, Athens, Rome, London and other cities.",
  "President Trump received information last year from Israeli intelligence that indicated Iran had delivered drones to Cuba, which could use them to attack the United States",
  "With the year drawing to a close, it's time to take a look at the main stories which impacted the defense industry in 2026, including Donald Trump's attacks on Venezuela and Cuba.",
  "Russia's official Father Frost has joined the war effort. He's brought military equipment to Russian troops fighting in Ukraine, visited mercenaries in Africa, and raised money to support soldiers.",
  "Moscow rules out permanent ceasefire 'regardless of the talks,' Lavrov says.",
  "Bus drivers briefly suspended services in a Haifa neighborhood and threatened a full strike in the city on Wednesday after a driver was assaulted",
  "SpaceX imposed restrictions on satellite communications in Ukraine in October after discovering that its systems were being used to control drones",
  "After a search that began in the 1970s, the art gallery in Perm, Russia, finally has a new home. Its lecture hall has an unplanned use: people shelter there when Ukrainian drones attack the city.",
  "Staff Sgt. Tamir Nimrodi, who was abducted alive by Hamas terrorists on October 7, 2023, was killed two days later in an Israeli strike in the northern Gaza Strip.",
  "Zelenskyy warns Russia planning significant New Year's Eve missile attack",
  "Ukraine has sent commandos to Africa and the Middle East since 2023 to weaken Russia. Two units fought alongside the rebels who toppled Syria's Assad",
  "The Palestinian death toll from the Israel-Hamas war has reached 75,000, Gaza's Health Ministry said",
  "Seattle's South Park neighborhood escaped major flooding this year, despite significant winter king tides.",
  "Radomir Saicic Wins Serbia’s Presidency by Landslide, Cementing Student List’s Rule",
  "PHOTOS: Supporters storm Kano stadium ahead of Atiku’s arrival",
  "US strengthens PNG’s earthquake and tsunami preparedness with seismic equipment donation",
  "In the Face of Flood Emergencies, Panama Extends Humanitarian Aid to Peru, Ecuador and Paraguay.",
  "Zimbabwe prepares to counter El Niño-linked drought",
  "Northeast to get major air connectivity boost under next UDAN phase",
  "Calls for evacuation of Ghanaians in Cuba premature – Prof. Antwi-Danso",
  "Is the US attack on Cuba legal?",
  "Wild children's brawls erupts at Louisiana trampoline park as police arrest 4 kids",
  "€250 million loan on its way to help out with last winter’s storm damage in Portugal",
  "Belarus hosts latest round of UAE-mediated exchanges of captured troops",
  "Russia and Ukraine exchange 350 prisoners of war each along the Belarus–Ukraine border, completing the first stage",
  "Germany blames Russia for foiled arson attack on key defence supplier",
  "Three injured after monkey attack in Western Equatoria’s Nzara County",
  "Zanzibar Adds US$1.8M for Missed Flood Homes",
  "Trump signs bill to protect California's giant sequoias from wildfire, but bigger forest bill falters",
  "Fund our project here: Could your home be at risk from rising seas? Scroll is investigating coastal flooding in Mumbai",
  "Nicola Jennings on Donald Trump and the attack on Cuba – cartoon",
  "US military kills 2 in strike on alleged drug boat in Caribbean",
  "UN Warns Landmines and Unexploded Ordnance Kill at Least 36 Civilians Every Month in Afghanistan",
  "Rare sight as two wild elephants clash in the middle of a road in Sri Lanka (Video)",
  "Insulated from real turmoil for decades, the continent is now grappling with an ever-present Russian threat and record-breaking wildfires",
])
  assert.deepEqual(events(t), [], "not an event: " + t);

/* Real events, in the right place and with the right name */
for (const [t, want] of [
  [
    "Update: Russia injures 3 in ballistic missile attack on Kyiv hours before New Year's ceasefire begins.",
    "Attack by Russia in Kyiv",
  ],
  ["Russian drone attack kills 4 civilians in Kharkiv Oblast.", "Attack by Russia in Kharkiv, 4 deaths"],
  ["Trump said the U.S. struck the military facility in Havana.", "Attack by the United States in Havana"],
  ["Bomb threat prompts evacuation of Frontier Airlines plane at New York airport", "Bomb threat in New York"],
  [
    "An out-of-control brush fire that grew to at least 600 acres overnight on Hawaii's Big Island is threatening dozens of homes, leading to mandatory evacuation orders.",
    "Fire in Hawaii",
  ],
  ["Avalanche kills four soldiers in Indian-administered Kashmir", "Avalanche in Kashmir, 4 deaths"],
  ["Gaza's Winter Emergency Committee warns that 230,000 families are at risk of flooding", "Flood risk in Gaza"],
  [
    "Multi-day periods of moderate to heavy rain across much of California this week will bring the potential for flash flooding",
    "Flood risk in California",
  ],
  ["Gunmen in northwestern Nigeria killed at least 18 people over the weekend", "Shooting in Nigeria, 18 deaths"],
])
  assert.deepEqual(events(t), [want], t);
assert.deepEqual(
  events(
    "Powerful explosions rock Kyiv as Russia launches a massive missile attack, hours after Zelensky warned of renewed strikes and ahead of a planned New Year ceasefire.",
  ),
  ["Attack by Russia in Kyiv"],
  "a warning that came first doesn't calm it down",
);
assert.equal(
  say(
    "Donald Trump's embrace of Chinese claims over Taiwan and attack on neighbor Cuba are rattling officials in Taipei",
  ).place?.name,
  "Cuba",
  "the place that was attacked, not the one where people are worried",
);
assert.equal(
  events(
    "One man was shot dead and five others injured in a mass shooting at a temple in California",
    "Teen high school pals killed in violent California highway crash",
  ).length,
  2,
  "a shooting and a road crash aren't one event",
);

/* One event stays one, and separate ones stay apart. Each list is what newsrooms really wrote, with the hours since they did. */
const hours = (...list) => list.map(([h, text, o]) => ({ ...say(text, o), time: now - h * 36e5, outlet: text }));
const wiki = (kind, h, text) => ({ ...log(kind, text), time: now - h * 36e5, dayOnly: true });
assert.deepEqual(
  events(
    wiki(
      "conflict",
      47,
      "Kursk Oblast governor Alexander Khinshtein reports at least 18 deaths from a Ukrainian strike in Lgov, Russia.",
    ),
    ...hours(
      [
        35,
        "A Ukrainian strike on the town of Lgov in Russia’s Kursk region killed at least 10 people and injured 27, according to the regional governor.",
      ],
      [
        19,
        "A U.S.-brokered New Year ceasefire between Russia and Ukraine began late Wednesday after Moscow and Kyiv accused each other of deadly strikes that killed over 20 people.",
      ],
      [
        12,
        "The death toll from Ukraine's attack on the Kursk region on Wednesday has risen to 21, local officials said in an update.",
      ],
      [
        6,
        "On the eve of a two-day New Year’s truce, a Ukrainian strike killed 23 people and injured 39 in Lgov, a Russian town near the Ukrainian border. The news outlet Agentstvo says only one other air attack on a Russian city has killed more people during the war.",
      ],
    ),
  ),
  ["Attack by Ukraine in Lgov, 21 deaths"],
  "one strike, told five ways",
);
assert.deepEqual(
  events(
    wiki(
      "incident",
      71,
      "At least 23 people are killed when a record-breaking 75-hour continuous snowfall causes multiple snow avalanches in Jammu and Kashmir, India.",
    ),
    wiki(
      "incident",
      23,
      "At least 65 people are killed and dozens are reported missing after an avalanche struck in Gurez, Jammu and Kashmir, India.",
    ),
    ...hours(
      [14, "At least 60 people feared buried under avalanche in Indian Kashmir valley"],
      [
        11,
        "At least 65 people were killed after an avalanche buried a remote village in Indian-controlled Kashmir, an Indian minister said Thursday.",
      ],
      [
        9,
        "At least 34 people were killed and dozens more feared trapped after a massive avalanche buried a remote Himalayan village in the Indian-controlled part of Kashmir, officials said Thursday.",
      ],
      [9.2, "At least 28 dead and 60 missing after Kashmir Avalanche", { home: "LK", local: true }],
    ),
  ),
  ["Avalanche in Jammu and Kashmir, 65 deaths"],
  "one avalanche, whichever name the place goes by and however slowly the news travels",
);
assert.deepEqual(
  events(
    ...hours(
      [6.4, "Pakistan says 45 militants, 23 soldiers killed in two separate clashes"],
      [4.6, "23 soldiers killed, 45 terrorists neutralised in security operations in Pakistan: Army"],
      [1.1, "Pakistan says 23 soldiers, 45 fighters killed in two provinces"],
    ),
  ).length,
  1,
  "the same clashes, counted from either side",
);
const SIX = ["Kharkiv", "Dnipro", "Kherson", "Zaporizhzhia", "Odesa", "Kyiv"];
for (const tolls of [
  [4, 6, 3, 5, 7, 8],
  [12, 12, 13, 12, 13, 12],
  [14, 16, 23, 35, 27, 18],
])
  assert.equal(
    events(...hours(...SIX.map((city, i) => [60 - 9 * i, `Russian strike on ${city} kills ${tolls[i]}`]))).length,
    6,
    "strikes on six cities aren't one event: " + tolls,
  );
assert.deepEqual(
  events(
    wiki(
      "conflict",
      23,
      "Three civilians, including an Al Jazeera cameraman, are killed following an airstrike on a hotel in Gedaref, Sudan.",
    ),
    ...hours(
      [19, "Drone attack on Sudan near Ethiopia border kills cameraman"],
      [11, "Al Jazeera cameraman killed in drone attack on hotel in eastern Sudan"],
    ),
  ),
  ["Drone attack in El Gedaref, 3 deaths"],
  "a border nearby doesn't make its country the attacker",
);
{
  const { groupReports } = await import("../site/intel/incidents.js");
  const [cuba] = groupReports(
    hours(
      [
        84,
        "OVERNIGHT: U.S. fighter jets destroyed four facilities in Havana, Cuba, suspected of housing attack drones",
      ],
      [
        21,
        "The U.S. strikes on Havana have dealt another blow to the America First approach on which the vice president built his reputation.",
      ],
      [2, "Nigeria recalls UN ambassador over reported remarks on US strikes on Havana"],
    ),
  );
  assert.match(cuba.title, /fighter jets destroyed/, "an event is titled by what happened, not by the latest reaction");
}
/* Places near fighting, however newsrooms spell them and whether or not they name the country */
for (const [t, place] of [
  ["Russian missiles strike Odesa port, oil prices jump", "Odesa, Ukraine"],
  ["Russian shelling of Kherson kills 3", "Kherson, Ukraine"],
  ["Drones hit Zaporizhzhya overnight, wounding five", "Zaporizhzhia, Ukraine"],
  ["Rebels attack Goma airport, killing six", "Goma, Democratic Republic of the Congo"],
  ["Shelling kills 12 in Nyala market", "Nyala, Sudan"],
  ["Fighting erupts in North Darfur’s Karnoi Locality", "North Darfur, Sudan"],
  ["Israel strikes southern Lebanon hours after hitting a bus in northern Tripoli", "Tripoli, Lebanon"],
  ["Rockets fired at Tripoli airport, killing three", "Tripoli, Libya"],
  ["23 dead in strike on Lgov, a town in Russia's Kursk region", "Lgov, Russia"],
])
  assert.equal(say(t).place?.name, place, "place: " + t);

/* Local newsrooms leave out what their readers know: which country, and sometimes which kind of trouble */
for (const [home, t, place, kind, n] of [
  [
    "SS",
    "Pibor claims over 1,000 killed in Gumuruk clashes; Jonglei denies involvement",
    "Jonglei, South Sudan",
    "conflict",
    1000,
  ],
  [
    "SS",
    "120 killed in four days of inter-communal violence in Tonj North, minister says",
    "South Sudan",
    "conflict",
    120,
  ],
  ["NG", "Gas Explosion Kills Three At Panel Beater’s Workshop In Niger", "Niger State, Nigeria", "incident", 3],
  ["NG", "41 Killed, 71 Injured As Articulated Truck Overturns In Niger", "Niger State, Nigeria", "incident", 41],
  [
    "AF",
    "Pakistan Says 19 Militants Killed in Paktika Airstrikes; Taliban Report 12 Civilian Deaths",
    "Paktika, Afghanistan",
    "conflict",
    19,
  ],
  ["AF", "Six Injured in Helmand Bomb Blast, Including Two Children", "Helmand, Afghanistan", "conflict", 0],
  ["EC", "At least 17 die in Esmeraldas floods and landslides", "Esmeraldas, Ecuador", "disaster", 17],
  ["AR", "Over 20,000 people evacuated in massive floods in six provinces", "Argentina", "disaster", 0],
  [
    "MZ",
    "Mozambique: Two fishermen killed and 550 homes affected by windstorm in Gaza province",
    "Gaza, Mozambique",
    undefined,
    undefined,
  ],
  [
    "ET",
    "Heavy Fighting Erupts on Ethiopia–Sudan Border a Day After PM Abiy Tells RSF to ‘Stay Away’",
    "Ethiopia",
    "conflict",
    0,
  ],
  ["CM", "12 Cameroon Soldiers Killed in Boko Haram, ISWAP Ambush on Lake Chad", undefined, "conflict", 12],
  ["ZW", "Boko Haram kills 56 Chad soldiers near Niger border, army says", "Chad", "conflict", 56],
  ["TH", "Speedboat carrying 20 foreigners and 3 crew sinks at Krabi sea", "Krabi, Thailand", "incident", 0],
  ["PH", "US strikes Cuban military targets in long-threatened operation", undefined, "conflict", 0],
  ["MZ", "Putin admits Russian cruise missile entered Finnish airspace", undefined, "conflict", 0],
]) {
  const r = say(t, { home, local: true });
  if (place || kind) assert.equal(r.kind ?? undefined, kind, "kind: " + t);
  if (kind) assert.equal(r.deaths, n, "deaths: " + t);
  if (kind && place) assert.equal(r.place?.name, place, "place: " + t);
}

assert.deepEqual(
  events(say("Pibor claims over 1,000 killed in Gumuruk clashes; Jonglei denies involvement", { home: "SS" })),
  ["Clashes in Jonglei, 1,000 deaths claimed"],
  "a toll that rests on a claim",
);
assert.deepEqual(
  events(
    say("Gas Explosion Kills Three At Workshop In Niger", { home: "NG" }),
    say("Gas Explosion Kills Three In Niger State"),
  ),
  ["Explosion in Niger State, 3 deaths"],
  "one place, whichever way it's written",
);
assert.deepEqual(
  events(say("Sudan famine: Starvation claims 650+ lives in Nuba Mountains", { home: "SD" })),
  ["Famine in Sudan, 650 deaths"],
  "claiming lives isn't a claim",
);
assert.deepEqual(
  events(say("Rutendo Matinyarare killed after bitter attacks on Tagwirei", { home: "ZW", local: true })),
  [],
  "a war of words",
);
assert.equal(
  say("One killed, seven injured in artillery shelling in Sudan’s Blue Nile state", { home: "SD" }).place?.name,
  "Blue Nile State, Sudan",
  "part of a longer name isn't another place",
);
assert.equal(
  say("Ethiopia Faces Growing Crises: Sudan Border Clashes, Questions Over UAE Involvement", { home: "ET" }).place
    ?.cc === "AE",
  false,
  "a question over a country isn't a place",
);

/* Wikipedia's log: always events, but the place and the name can still go wrong */
for (const [kind, t, want] of [
  [
    "incident",
    "Fourteen people are killed and seven others are injured in a fire at a retirement home in Porto Belo, Santa Catarina, Brazil.",
    /^Fire in (?!Porto\b)/,
  ],
  [
    "incident",
    "At least two people are killed in a massive explosion at a chemical plant in Xinjiang County, Shanxi, China.",
    /^Explosion in (?!Xinjiang)/,
  ],
  [
    "conflict",
    "American Airlines and Delta Air Lines cancel flights to Cuba following the U.S. strikes.",
    /^(?!Attack)/,
  ],
  [
    "conflict",
    "Protesters hurl petrol bombs at the residences of the food minister in Dhaka.",
    /^(?!Airstrike|Strike|Bombing)/,
  ],
  [
    "incident",
    "The health ministry reports that the death toll from Ebola has surpassed 7,000 people in Congo.",
    /^Disease/,
  ],
  [
    "incident",
    "Six people are killed and three are missing following a shipwreck off Esmeraldas, Ecuador.",
    /^Boat accident/,
  ],
]) {
  const [got = ""] = events(log(kind, t));
  assert.match(got, want, t);
}

assert.deepEqual(
  events(
    ...[
      "fifteen more bodies are found, bringing the death toll to 33",
      "the death toll rises to 42",
      "the death toll rises to 50",
    ].map((t, i) => ({
      ...log("incident", `After an explosion in a coal mine in Asansol, India, ${t}.`),
      time: now - (6 - 2 * i) * 864e5,
    })),
  ),
  ["Explosion in Asansol, 50 deaths"],
  "a rising toll is one disaster",
);

/* Who attacked whom */
const pair = t => {
  const r = say(t);
  const l = link(r.text, r.place);
  return l && `${l.from}>${l.to} ${l.type}`;
};
for (const [t, want] of [
  [
    "Donald Trump's embrace of Chinese territorial claims over Taiwan and attack on sovereign neighbor Cuba are rattling officials",
    null,
  ],
  [
    "Israeli intelligence indicated Iran had delivered drones to Cuba, which could use them to attack the United States",
    null,
  ],
  ["Cuba weighs 'military strike' against US as Iran urges Havana to retaliate", null],
  ["NATO member Finland buys $85m advanced drone detection radar after intercepting Russian missile.", null],
  [
    "The Israeli army said it targeted the head of the militant group Hezbollah's military wing in an airstrike south of Beirut",
    null,
  ],
  ["Ukrainian missile reportedly strikes southern Russian air base.", "c:UA>c:RU attack"],
  ["Russian drone strikes kill eight in Kyiv", "c:RU>c:UA attack"],
])
  assert.equal(pair(t), want, t);
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.log("All label checks passed");
