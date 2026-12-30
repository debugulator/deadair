// Everything you're likely to want to change lives here.
export const NAME = "Dead Air";

// News accounts on Bluesky. Headlines stream in live from these.
export const OUTLETS = {
  "reuters.com": "Reuters",
  "apnews.com": "AP",
  "aljazeera.com": "Al Jazeera",
  "bloomberg.com": "Bloomberg",
  "euronews.com": "Euronews",
  "theguardian.com": "The Guardian",
  "npr.org": "NPR",
  "cnn.com": "CNN",
  "nbcnews.com": "NBC News",
  "cbsnews.com": "CBS News",
  "cnbc.com": "CNBC",
  "usatoday.com": "USA Today",
  "nytimes.com": "New York Times",
  "washingtonpost.com": "Washington Post",
  "wsj.com": "Wall Street Journal",
  "latimes.com": "Los Angeles Times",
  "nypost.com": "New York Post",
  "newsweek.com": "Newsweek",
  "politico.com": "Politico",
  "axios.com": "Axios",
  "thehill.com": "The Hill",
  "seattletimes.com": "Seattle Times",
  "kuow.org": "KUOW",
  "kyivindependent.com": "Kyiv Independent",
  "meduza.io": "Meduza",
  "timesofisrael.com": "Times of Israel",
  "japantimes.co.jp": "Japan Times",
  "propublica.org": "ProPublica",
  "bellingcat.com": "Bellingcat",
  "404media.co": "404 Media",
  "bleepingcomputer.com": "BleepingComputer",
  "netblocks.org": "NetBlocks",
  "thehindu.com": "The Hindu",
  "scroll.in": "Scroll",
  "hongkongfp.com": "Hong Kong Free Press",
  "thediplomat.com": "The Diplomat",
  "asia.nikkei.com": "Nikkei Asia",
  "thenationalnews.com": "The National",
  "news.abc.net.au": "ABC News Australia",
  "theglobeandmail.com": "The Globe and Mail",
  "globalnews.ca": "Global News",
  "insightcrime.org": "InSight Crime",
  "politico.eu": "Politico Europe",
  "the-independent.com": "The Independent",
  "news.sky.com": "Sky News",
  "financialtimes.com": "Financial Times",
  "kyivpost.com": "Kyiv Post",
  "themoscowtimes.com": "The Moscow Times",
  "unocha.org": "UN Humanitarian",
  "msf.org": "Doctors Without Borders",
  "nws.noaa.gov": "US National Weather Service",
  "who.int": "WHO",
};

// Local newsrooms whose own site lets a web page read its headlines. Each needs its country's code, then its name, and an entry
// in connect-src in index.html. Only add ones that write in English and report news rather than campaign.
export const PAPERS = {
  "www.premiumtimesng.com": "NG Premium Times",
  "www.channelstv.com": "NG Channels TV",
  "dailytrust.com": "NG Daily Trust",
  "www.citinewsroom.com": "GH Citi Newsroom",
  "www.myjoyonline.com": "GH MyJoyOnline",
  "www.independent.co.ug": "UG The Independent (Uganda)",
  "www.thechanzo.com": "TZ The Chanzo",
  "www.ktpress.rw": "RW KT Press",
  "www.thereporterethiopia.com": "ET The Reporter (Ethiopia)",
  "www.borkena.com": "ET Borkena",
  "www.somaliguardian.com": "SO Somali Guardian",
  "www.dabangasudan.org/en": "SD Radio Dabanga",
  "eyeradio.org": "SS Eye Radio",
  "mwnation.com": "MW The Nation (Malawi)",
  "www.lusakatimes.com": "ZM Lusaka Times",
  "newzimbabwe.com": "ZW New Zimbabwe",
  "zimlive.com": "ZW ZimLive",
  "cite.org.zw": "ZW CITE",
  "clubofmozambique.com": "MZ Club of Mozambique",
  "namibian.com.na": "NA The Namibian",
  "thesierraleonetelegraph.com": "SL Sierra Leone Telegraph",
  "frontpageafricaonline.com": "LR FrontPageAfrica",
  "mimimefoinfos.com": "CM Mimi Mefo Info",
  "www.standard.gm": "GM The Standard (Gambia)",
  "www.moroccoworldnews.com": "MA Morocco World News",
  "www.dailynewsegypt.com": "EG Daily News Egypt",
  "npasyria.com/en": "SY North Press Agency",
  "english.enabbaladi.net": "SY Enab Baladi",
  "www.iraqinews.com": "IQ Iraqi News",
  "www.en-hrana.org": "IR HRANA",
  "www.imemc.org": "PS IMEMC",
  "www.khaama.com": "AF Khaama Press",
  "kabulnow.com": "AF KabulNow",
  "www.ariananews.af": "AF Ariana News",
  "www.timesca.com": "KZ Times of Central Asia",
  "english.onlinekhabar.com": "NP Onlinekhabar",
  "eastmojo.com": "IN EastMojo",
  "www.ukhrultimes.com": "IN Ukhrul Times",
  "www.newswire.lk": "LK Newswire",
  "www.economynext.com": "LK EconomyNext",
  "www.irrawaddy.com": "MM The Irrawaddy",
  "myanmar-now.org/en": "MM Myanmar Now",
  "english.dvb.no": "MM DVB",
  "www.cambojanews.com": "KH CamboJA",
  "phnompenhpost.com": "KH Phnom Penh Post",
  "thethaiger.com": "TH The Thaiger",
  "www.rappler.com": "PH Rappler",
  "www.mindanews.com": "PH MindaNews",
  "www.dailynk.com/english": "KP Daily NK",
  "www.postcourier.com.pg": "PG Post-Courier",
  "www.islandsbusiness.com": "FJ Islands Business",
  "www.mexiconewsdaily.com": "MX Mexico News Daily",
  "qcostarica.com": "CR Q Costa Rica",
  "newsroompanama.com": "PA Newsroom Panama",
  "haitiantimes.com": "HT The Haitian Times",
  "www.caracaschronicles.com": "VE Caracas Chronicles",
  "www.colombiareports.com": "CO Colombia Reports",
  "cuencahighlife.com": "EC CuencaHighLife",
  "www.riotimesonline.com": "BR The Rio Times",
  "www.buenosairesherald.com": "AR Buenos Aires Herald",
  "notesfrompoland.com": "PL Notes from Poland",
  "praguemorning.cz": "CZ Prague Morning",
  "dailynewshungary.com": "HU Daily News Hungary",
  "www.sofiaglobe.com": "BG The Sofia Globe",
  "www.balkaninsight.com": "RS Balkan Insight",
  "sarajevotimes.com": "BA Sarajevo Times",
  "www.tiranatimes.com": "AL Tirana Times",
  "www.prishtinainsight.com": "XK Prishtina Insight",
  "www.moldovalive.md": "MD Moldova Live",
  "www.civil.ge": "GE Civil Georgia",
  "www.evnreport.com": "AM EVN Report",
  "euromaidanpress.com": "UA Euromaidan Press",
  "www.portugalresident.com": "PT Portugal Resident",
  "www.theolivepress.es": "ES The Olive Press",
  "cphpost.dk": "DK The Copenhagen Post",
  "www.icelandreview.com": "IS Iceland Review",
};
// These also carry plenty of news from abroad, so a headline of theirs that names no place could be about anywhere.
export const WORLDLY = [
  "www.rappler.com",
  "newzimbabwe.com",
  "www.riotimesonline.com",
  "www.iraqinews.com",
  "www.balkaninsight.com",
  "www.timesca.com",
];
// The address of the relay in relay/, such as "https://deadair-relay.NAME.workers.dev", or "" to do without one. Also goes in connect-src in index.html.
export const RELAY = "https://deadair-relay.andkyle.workers.dev";
// Newsrooms that only the relay can read: country, name, host, and whether a headline naming no place is about that country.
export const WIRES = {
  tamazuj: ["SS", "Radio Tamazuj", "www.radiotamazuj.org", true],
  garowe: ["SO", "Garowe Online", "www.garoweonline.com", false],
  sudantribune: ["SD", "Sudan Tribune", "sudantribune.com", true],
  rnzpacific: ["NZ", "RNZ Pacific", "www.rnz.co.nz", false],
  eurasianet: ["KZ", "Eurasianet", "eurasianet.org", false],
};
export const NEWSROOMS =
  Object.keys(OUTLETS).length + Object.keys(PAPERS).length + (RELAY ? Object.keys(WIRES).length : 0);

// Which of the first list cover one area, and where it is. Their posts count as local news there.
export const LOCAL = {
  "Seattle Times": [47.61, -122.33],
  KUOW: [47.61, -122.33],
  "Los Angeles Times": [34.05, -118.24],
  "New York Post": [40.75, -73.99],
};

// States and provinces, as postal code and name. Used to read emergency declarations and to ask FEMA about one state.
export const STATES = {
  US: "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming",
  CA: "BC British Columbia|AB Alberta|SK Saskatchewan|MB Manitoba|ON Ontario|QC Quebec|NB New Brunswick|NS Nova Scotia|PE Prince Edward Island|NL Newfoundland and Labrador|YT Yukon|NT Northwest Territories|NU Nunavut",
};
// Local newsrooms trusted to report an emergency declaration on their own, besides government sites and the outlets above. Any other site needs a second one to back it up.
export const TRUSTED = [
  "cbc.ca",
  "ctvnews.ca",
  "globalnews.ca",
  "cp24.com",
  "aptnnews.ca",
  "nunatsiaq.com",
  "cabinradio.ca",
  "winnipegfreepress.com",
  "stateline.org",
  "newsfromthestates.com",
  "abcnews.go.com",
  "abcnews.com",
  "opb.org",
  "route-fifty.com",
  "statescoop.com",
  "govtech.com",
  "missouriindependent.com",
  "marylandmatters.org",
  "virginiamercury.com",
  "georgiarecorder.com",
  "kansasreflector.com",
  "newjerseymonitor.com",
  "washingtonstatestandard.com",
  "westvirginiawatch.com",
  "calmatters.org",
  "wyofile.com",
  "kcur.org",
  "nj.com",
  "silive.com",
  "cleveland.com",
  "oregonlive.com",
  "mlive.com",
];

// Words whose posting rate on Bluesky is tracked.
export const CHATTER = ["earthquake", "explosion", "power outage", "internet down", "evacuation"];

// Status pages checked for the "Internet services" list.
export const SERVICES = {
  Cloudflare: "https://www.cloudflarestatus.com",
  Akamai: "https://www.akamaistatus.com",
  GitHub: "https://www.githubstatus.com",
  DigitalOcean: "https://status.digitalocean.com",
  Linode: "https://status.linode.com",
  Vercel: "https://www.vercel-status.com",
  Atlassian: "https://status.atlassian.com",
  Twilio: "https://status.twilio.com",
  Discord: "https://discordstatus.com",
};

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
  flood: { name: "Floods", d: "M2 8.5c3.3-3.4 5.5 2.6 10 0s6.7 2.4 10 0M2 15.5c3.3-3.4 5.5 2.6 10 0s6.7 2.4 10 0" },
  fire: {
    name: "Wildfires",
    fill: 1,
    d: "M12.5 1.5c.6 4.5 6 6.9 6 13a6.5 6.5 0 0 1-13 0c0-3.4 2-5 2.5-7.5 1.7 1 2.6 2.3 2.8 4 1.5-2.5 2.2-5.5 1.7-9.5z",
  },
  volcano: { name: "Volcanoes", d: "M2 21 8.5 10.5h7L22 21zM12 2.5v4M7 3.5l1.5 3.2M17 3.5l-1.5 3.2" },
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

// Cloud regions: id, label, longitude, latitude. Each one is contacted directly from your browser.
const t = s =>
  s
    .trim()
    .split("\n")
    .map(l => {
      const [id, label, lon, lat] = l.split("|");
      return { id, label, lon: +lon, lat: +lat };
    });
export const CLOUDS = [
  {
    id: "aws",
    name: "AWS",
    url: r => `https://dynamodb.${r}.amazonaws.com/ping`,
    regions: t(`
us-east-1|N. Virginia|-77.5|39
us-east-2|Ohio|-83|40
us-west-1|N. California|-121.9|37.3
us-west-2|Oregon|-119.7|45.8
ca-central-1|Montreal|-73.6|45.5
ca-west-1|Calgary|-114.1|51
mx-central-1|Querétaro|-100.4|20.6
sa-east-1|São Paulo|-46.6|-23.5
eu-west-1|Dublin|-6.3|53.3
eu-west-2|London|-0.1|51.5
eu-west-3|Paris|2.3|48.9
eu-central-1|Frankfurt|8.7|50.1
eu-central-2|Zurich|8.5|47.4
eu-north-1|Stockholm|18|59.3
eu-south-1|Milan|9.2|45.5
eu-south-2|Zaragoza|-0.9|41.6
af-south-1|Cape Town|18.4|-33.9
il-central-1|Tel Aviv|34.8|32.1
me-central-1|UAE|54.4|24.4
me-south-1|Bahrain|50.6|26.1
ap-south-1|Mumbai|72.9|19.1
ap-south-2|Hyderabad|78.5|17.4
ap-southeast-1|Singapore|103.8|1.3
ap-southeast-2|Sydney|151.2|-33.9
ap-southeast-3|Jakarta|106.8|-6.2
ap-southeast-4|Melbourne|145|-37.8
ap-southeast-5|Malaysia|101.7|3.1
ap-southeast-6|Auckland|174.8|-36.9
ap-southeast-7|Bangkok|100.5|13.8
ap-northeast-1|Tokyo|139.7|35.7
ap-northeast-2|Seoul|127|37.6
ap-northeast-3|Osaka|135.5|34.7
ap-east-1|Hong Kong|114.2|22.3
ap-east-2|Taipei|121.5|25`),
  },
  {
    id: "azure",
    name: "Azure",
    url: r => `https://${r}.api.cognitive.microsoft.com/`,
    opaque: 1,
    regions: t(`
eastus|Virginia|-78.4|37.4
eastus2|Virginia 2|-78.2|36.7
centralus|Iowa|-93.6|41.6
northcentralus|Illinois|-87.6|41.9
southcentralus|Texas|-98.5|29.4
westus|California|-122.4|37.8
westus2|Washington|-119.9|47.2
westus3|Phoenix|-112.1|33.4
canadacentral|Toronto|-79.4|43.7
canadaeast|Quebec City|-71.2|46.8
brazilsouth|São Paulo|-46.6|-23.6
northeurope|Dublin|-6.3|53.4
westeurope|Amsterdam|4.9|52.4
uksouth|London|-0.1|51.6
ukwest|Cardiff|-3.2|51.5
francecentral|Paris|2.4|48.8
germanywestcentral|Frankfurt|8.7|50.2
switzerlandnorth|Zurich|8.6|47.5
norwayeast|Oslo|10.8|59.9
swedencentral|Gävle|17.1|60.7
italynorth|Milan|9.2|45.4
spaincentral|Madrid|-3.7|40.4
polandcentral|Warsaw|21|52.2
qatarcentral|Doha|51.5|25.3
uaenorth|Dubai|55.3|25.3
southafricanorth|Johannesburg|28|-26.2
centralindia|Pune|73.9|18.6
southindia|Chennai|80.2|13
jioindiawest|Jamnagar|70.1|22.5
eastasia|Hong Kong|114.2|22.4
southeastasia|Singapore|103.8|1.4
australiaeast|Sydney|151.2|-33.8
newzealandnorth|Auckland|174.8|-36.8
japaneast|Tokyo|139.8|35.6
japanwest|Osaka|135.5|34.6
koreacentral|Seoul|127|37.5
indonesiacentral|Jakarta|106.8|-6.3
malaysiawest|Kuala Lumpur|101.7|3.2`),
  },
  {
    id: "oracle",
    name: "Oracle Cloud",
    url: r => `https://objectstorage.${r}.oraclecloud.com/`,
    opaque: 1,
    regions: t(`
us-ashburn-1|Ashburn|-77.5|39.1
us-phoenix-1|Phoenix|-112.1|33.5
ca-toronto-1|Toronto|-79.4|43.6
mx-queretaro-1|Querétaro|-100.4|20.7
sa-bogota-1|Bogotá|-74.1|4.7
sa-santiago-1|Santiago|-70.7|-33.4
sa-saopaulo-1|São Paulo|-46.7|-23.5
uk-london-1|London|-0.2|51.5
eu-frankfurt-1|Frankfurt|8.6|50.1
eu-madrid-1|Madrid|-3.7|40.5
eu-stockholm-1|Stockholm|18.1|59.3
il-jerusalem-1|Jerusalem|35.2|31.8
me-jeddah-1|Jeddah|39.2|21.5
me-riyadh-1|Riyadh|46.7|24.7
me-dubai-1|Dubai|55.3|25.2
me-abudhabi-1|Abu Dhabi|54.4|24.5
af-johannesburg-1|Johannesburg|28.1|-26.2
ap-mumbai-1|Mumbai|72.8|19
ap-singapore-1|Singapore|103.9|1.3
ap-tokyo-1|Tokyo|139.7|35.6
ap-seoul-1|Seoul|127.1|37.6
ap-sydney-1|Sydney|151.1|-33.9`),
  },
  {
    id: "alibaba",
    name: "Alibaba Cloud",
    url: r => `https://oss-${r}.aliyuncs.com/`,
    opaque: 1,
    regions: t(`
cn-hangzhou|Hangzhou|120.2|30.3
cn-shanghai|Shanghai|121.5|31.2
cn-beijing|Beijing|116.4|39.9
cn-shenzhen|Shenzhen|114.1|22.5
cn-hongkong|Hong Kong|114.1|22.3
me-east-1|Dubai|55.2|25.2`),
  },
];

// Background on places that have been down for a long time, so they aren't mistaken for breaking news.
export const KNOWN_DOWN = {
  "aws:me-south-1":
    "Drone strikes damaged this region in March 2026. In September 2026 AWS said it couldn't restore anything stored only here.",
};

// "Check any site" asks one volunteer machine in each of these countries.
export const CHECK_FROM =
  "US CA MX BR AR CL GB FR DE ES IT SE PL UA TR IL AE ZA KE NG IN SG ID JP KR HK TW AU NZ RU".split(" ");

/* ---------- Layout ---------- */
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
    cats: ["incident", "quake", "storm", "weather", "flood", "fire", "volcano", "drought", "health"],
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
