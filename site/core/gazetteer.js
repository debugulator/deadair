// Names for places that the country and city lists don't cover: nicknames, nationalities, and areas in the news.

export const ALIAS = {
  US: "us|u s|usa|america|united states of america",
  GB: "uk|u k|britain|great britain|england|scotland|wales|northern ireland",
  AE: "uae|u a e|emirates",
  KR: "s korea|south korea",
  KP: "n korea|north korea",
  CZ: "czech republic|czechia",
  CI: "ivory coast|cote d ivoire",
  CD: "dr congo|drc|democratic republic of congo|democratic republic of the congo",
  CG: "republic of the congo",
  RU: "russia",
  SY: "syria",
  IR: "iran",
  LA: "laos",
  VN: "vietnam",
  MM: "myanmar|burma",
  TR: "turkey|turkiye",
  MK: "north macedonia|macedonia",
  PS: "palestine|palestinian territories",
  SZ: "eswatini|swaziland",
  CV: "cape verde",
  TL: "east timor|timor leste",
  BA: "bosnia",
  CF: "central african republic",
  TW: "taiwan",
  VE: "venezuela",
  BO: "bolivia",
  TZ: "tanzania",
  MD: "moldova",
  BN: "brunei",
  SO: "somalia",
  SX: "sint maarten",
};
export const DEMONYM = {
  US: "american",
  GB: "british|scottish|welsh",
  FR: "french",
  DE: "german",
  ES: "spanish",
  IT: "italian",
  RU: "russian",
  UA: "ukrainian",
  PL: "polish",
  TR: "turkish",
  GR: "greek",
  IL: "israeli",
  PS: "palestinian",
  LB: "lebanese",
  SY: "syrian",
  IQ: "iraqi",
  IR: "iranian",
  YE: "yemeni|houthi|houthis",
  SA: "saudi",
  JO: "jordanian",
  EG: "egyptian",
  LY: "libyan",
  SD: "sudanese",
  SS: "south sudanese",
  ET: "ethiopian",
  ER: "eritrean",
  SO: "somali",
  KE: "kenyan",
  NG: "nigerian",
  ML: "malian",
  NE: "nigerien",
  BF: "burkinabe",
  CD: "congolese",
  RW: "rwandan",
  ZA: "south african",
  MZ: "mozambican",
  AF: "afghan",
  PK: "pakistani",
  IN: "indian",
  BD: "bangladeshi",
  LK: "sri lankan",
  NP: "nepali|nepalese",
  MM: "burmese",
  TH: "thai",
  KH: "cambodian",
  VN: "vietnamese",
  PH: "philippine|filipino",
  ID: "indonesian",
  MY: "malaysian",
  CN: "chinese",
  TW: "taiwanese",
  JP: "japanese",
  KR: "south korean",
  KP: "north korean",
  AU: "australian",
  NZ: "new zealander",
  CA: "canadian",
  MX: "mexican",
  CU: "cuban",
  HT: "haitian",
  CO: "colombian",
  VE: "venezuelan",
  EC: "ecuadorian",
  PE: "peruvian",
  BR: "brazilian",
  CL: "chilean",
  AR: "argentine|argentinian",
  GE: "georgian",
  AM: "armenian",
  AZ: "azerbaijani",
  RS: "serbian",
  XK: "kosovan",
};
// Areas in the news that aren't countries or cities: name, country, longitude, latitude.
export const AREAS = `Gaza|PS|34.43|31.48
Lake Chad|TD|14.2|13
Gaza Strip|PS|34.43|31.48
West Bank|PS|35.25|31.95
Khan Younis|PS|34.3|31.35
Rafah|PS|34.25|31.29
Jenin|PS|35.3|32.46
Golan Heights|SY|35.8|33
Crimea|UA|34.2|45.2
Donbas|UA|38|48.3
Darfur|SD|25|13.5
El Fasher|SD|25.35|13.63
Tigray|ET|39|14
Amhara|ET|38|11.6
Kashmir|IN|75|34
Sinai|EG|33.8|29.5
Red Sea|YE|40.5|17
Bab el-Mandeb|YE|43.3|12.6
Bab el-Mandeb Strait|YE|43.3|12.6
Crimean Bridge|UA|36.5|45.3
Black Sea|UA|33|44.5
Strait of Hormuz|IR|56.4|26.6
Persian Gulf|IR|51.5|27
Gulf of Aden|YE|48|12.5
Taiwan Strait|TW|119.5|24.5
South China Sea|PH|114|13
Hodeidah|YE|42.95|14.8
Taiz|YE|44.02|13.58
Mocha|YE|43.25|13.32
Kursk|RU|36.19|51.73
Belgorod|RU|36.59|50.6
Rakhine|MM|93.6|20
Balochistan|PK|66|28.5
Khyber Pakhtunkhwa|PK|71.5|34
Tenerife|ES|-16.5|28.3`;
// Parts of the US that news names without a state. They place a story in the country, not at a spot.
export const WIDE =
  "East Coast|West Coast|Gulf Coast|Midwest|Northeast|Pacific Northwest|New England|Great Plains|Great Lakes|Deep South".split(
    "|",
  );
