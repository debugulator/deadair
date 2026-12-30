// Opens the site in a real browser with every outside service faked, so tests never touch the network.
import { european, national, spot } from "./samples.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../site", import.meta.url));
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
// Files the deploy normally prepares.
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const prepared = {
  "/data/deaths.json": {
    from: "2026-01",
    to: "2026-11",
    unplaced: { SD: [812, 40] },
    regions: {
      "MEX-2711": [1480, 610, ["Sinaloa Cartel - Chapitos and Sinaloa Cartel - Mayos"]],
      "MEX-2706": [140, 90, ["Cartel A and Cartel B"]],
      "NGA-2839": [0, 1, []],
    },
  },
  "/data/travel.json": {
    us: {
      made: day(0),
      list: { CU: [3, day(2), "https://travel.state.gov/cub"], UA: [4, day(90), "https://travel.state.gov/ukr"] },
    },
    ca: { made: day(20), list: { CU: [2, 0, day(28), "https://travel.gc.ca/destinations/cuba"] } },
  },
  "/data/blueprint.json": {
    updated: day(20),
    subjects: ["energy", "immigration"],
    second: {
      updated: "2026-02",
      stated: [28, 58],
      agencies: [
        ["Department of Energy", 30, 10, 5, 4],
        ["Department of Labor", 28, 3, 6, 2],
      ],
    },
    goals: Array.from({ length: 40 }, (_, i) => [
      i === 2 ? "2d460b19000000" : i === 4 ? "c14c64d6000000" : "goal00000000" + i,
      i % 3 ? "Dept. of Energy" : "Dept. of Labor",
      i === 1 ? "Goal with <img src=x onerror=window.__w=1> markup" : "Goal number " + i,
      i % 3,
      i % 3 === 2 ? day(20 + i * 12) : "",
      [i % 2],
      i === 5 ? 1 : 0,
    ]),
  },
};
const srv = http
  .createServer((q, r) => {
    const name = q.url.split("?")[0];
    if (prepared[name]) {
      r.writeHead(200, { "content-type": "application/json" });
      return r.end(JSON.stringify(prepared[name]));
    }
    let f = path.join(root, path.normalize(name));
    if (f.endsWith("/")) f += "index.html";
    fs.readFile(f, (e, b) => {
      if (e) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { "content-type": mime[path.extname(f)] || "text/plain" });
      r.end(b);
    });
  })
  .listen(0);
export const port = await new Promise(r => srv.on("listening", () => r(srv.address().port)));
const N = Date.now();
const H = 36e5;
const iso = t => new Date(t).toISOString();
const q = (id, m, place, lon, lat, h, x = {}) => ({
  type: "Feature",
  id,
  geometry: { type: "Point", coordinates: [lon, lat, 20] },
  properties: {
    mag: m,
    place,
    time: N - h * H,
    url: "https://earthquake.usgs.gov/e/" + id,
    type: "earthquake",
    alert: null,
    tsunami: 0,
    felt: null,
    ...x,
  },
});
const gd = (t, id, al, name, c, lon, lat, h) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lon, lat] },
  properties: {
    eventtype: t,
    eventid: id,
    alertlevel: al,
    name,
    description: name,
    country: c,
    fromdate: iso(N - h * H).slice(0, 19),
    todate: iso(N - H).slice(0, 19),
    iscurrent: "true",
    severitydata: { severity: 5, severitytext: "Magnitude 5M, Depth:10km" },
  },
});
const wikiDay = `<div class="current-events-content"><p><b>Armed conflicts and attacks</b></p><ul><li><a href="/w">Middle Eastern crisis</a><ul><li><a>Yemeni civil war</a><ul><li><a>Saudi Arabia</a> intercepts three drones over its airspace fired by the <a>Houthis</a> from the Houthi-controlled territory of Yemen. <a href="https://www.aljazeera.com/1">(Al Jazeera)</a></li><li>The Houthi-run Saba News Agency reports that over ten people were killed and several others wounded in a Saudi Arabian attack in Mocha, Yemen. <a href="https://www.reuters.com/2">(Reuters)</a></li></ul></li></ul></li><li><a>2026 United States attack on Cuba</a><ul><li>The United States launches an attack on Havana Harbor in Havana, Cuba, triggering widespread international concern. One person is injured in the strikes. <a href="https://www.cnn.com/3">(CNN)</a></li><li>American Airlines and Delta Air Lines cancel flights to Cuba following the U.S. strikes. <a href="https://www.cbsnews.com/4">(CBS News)</a></li><li>Cuba severs diplomatic relations with the United States in response. <a href="https://www.cnn.com/9">(CNN)</a></li></ul></li><li>Eight people are killed in Russian drone strikes in Kyiv, Ukraine. <a href="https://apnews.com/11">(AP)</a></li></ul><p><b>Disasters and accidents</b></p><ul><li>At least 45 people are killed when a ferry capsizes near Manila, Philippines. <a href="https://apnews.com/5">(AP)</a></li></ul></div>`;
const wars = `<table class="wikitable"><tr><th>S</th></tr><tr><td>1948</td><td><a>Arab–Israeli</a></td><td>Asia</td><td><a>Israel</a><a>Palestine</a></td></tr><tr><td>1</td><td><a>Russo-Ukrainian war</a></td><td>E</td><td><a>Ukraine</a><a>Russia</a></td></tr><tr><td>1</td><td><a>Sudanese civil wars</a></td><td>E</td><td><a>Sudan</a></td></tr><tr><td>1</td><td><a>Congolese conflicts</a></td><td>E</td><td><a>Democratic Republic of the Congo</a></td></tr></table><table class="wikitable"><tr><th>S</th></tr><tr><td>1</td><td><a>Colombian conflict</a></td><td>A</td><td><a>Colombia</a></td></tr></table>`;
const cfNames =
  "Amsterdam, Netherlands - (AMS)|ok;Caracas, Venezuela - (CCS)|partial_outage;Tokyo, Japan - (NRT)|ok;Lagos, Nigeria - (LOS)|under_maintenance;Bogotá, Colombia - (BOG)|ok;Seattle, United States - (SEA)|ok;Qinzhou, China - (QWJ)|ok;Paris, France - (CDG)|ok;Mumbai, India - (BOM)|ok;Sydney, Australia - (SYD)|ok;Gaborone, Botswana - (GBE)|partial_outage;Port-au-Prince, Haiti - (PAP)|ok;Miami, United States - (MIA)|ok"
    .split(";")
    .map(s => {
      const [n, x] = s.split("|");
      return {
        name: n,
        status: x === "ok" ? "operational" : x,
        updated_at: iso(N - (n.includes("CCS") ? 1.5 : 500) * H),
      };
    });
const al = (type, code, name, ds, v, hv, h, level = "critical") => ({
  datasource: ds,
  entity: { code, name, type, attrs: {} },
  time: Math.floor((N - h * H) / 1000),
  level,
  value: v,
  historyValue: hv,
});
const dids = {
  "reuters.com": "did:plc:r",
  "aljazeera.com": "did:plc:a",
  "cnn.com": "did:plc:c",
  "apnews.com": "did:plc:p",
  "npr.org": "did:plc:n",
};
const post = (did, k, text, m, ext) => ({
  post: {
    uri: `at://${did}/app.bsky.feed.post/${k}`,
    indexedAt: iso(N - m * 6e4),
    record: { text, embed: ext ? { external: ext } : undefined },
    author: { did, handle: "x" },
  },
});
const feeds = {
  "did:plc:p": [
    post("did:plc:p", "20", "At least 41 people are dead after a truck collision in Nigeria, police say", 50),
    post("did:plc:p", "21", "How to make the perfect holiday cookie: recipes from our readers", 30),
  ],
  "did:plc:n": [post("did:plc:n", "22", "A truck crash in northern Nigeria has killed at least 41 people", 35)],
  "did:plc:r": [
    post("did:plc:r", "19", "Truck crash kills at least 41 in Nigeria", 62),
    post("did:plc:r", "1", "South Korea December exports seen rising 87.9%", 9),
    post("did:plc:r", "2", "Ukraine strikes Russian oil refinery in Ryazan", 25, {
      uri: "https://reut.rs/a",
      title: "x",
    }),
    post("did:plc:r", "3", "Israeli airstrike kills 14 in southern Lebanon", 70),
  ],
  "did:plc:a": [
    post("did:plc:a", "4", "Magnitude 6.8 earthquake shakes northern Japan", 40),
    post("did:plc:a", "5", "Power outage hits Caracas and much of western Venezuela", 80),
  ],
  "did:plc:c": [
    post(
      "did:plc:c",
      "6",
      "Trump hints at possible further US attacks on Cuba, saying ‘we’re not finished’ <img src=x onerror=alert(1)>",
      15,
    ),
  ],
};
const js = o => ({
  status: 200,
  contentType: "application/json",
  headers: { "access-control-allow-origin": "*" },
  body: JSON.stringify(o),
});
export function answer(u, m) {
  const one = spot(u);
  if (one) return js(one);
  if (u.includes("/wp-json/"))
    return js(
      u.includes("eyeradio.org")
        ? [
            {
              date_gmt: new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 19),
              link: "https://eyeradio.org/clashes/",
              title: { rendered: "Pibor claims over 1,000 killed in Gumuruk clashes; Jonglei denies involvement" },
            },
          ]
        : [],
    );
  if (u.includes("getProfiles"))
    return js({ profiles: Object.entries(dids).map(([handle, did]) => ({ handle, did, displayName: handle })) });
  if (u.includes("2.5_day"))
    return js({
      features: [
        q("a", 6.8, "45 km NE of Hachinohe, Japan", 142, 40.8, 0.7, { felt: 1200, tsunami: 1, alert: "yellow" }),
        q("b", 2.6, "11 km E of Pāhala, Hawaii", -155.4, 19.2, 3),
        q("c", 4.8, "60 km S of Táchira, Venezuela", -72, 7.6, 5),
      ],
    });
  if (u.includes("4.5_week"))
    return js({
      features: [
        q("a", 6.8, "45 km NE of Hachinohe, Japan", 142, 40.8, 0.7),
        q("d", 7.1, "Kermadec Islands", -178, -30, 60, { alert: "green" }),
        q("e", 5.2, "South Sandwich", -26, -57, 30),
      ],
    });
  if (u.endsWith("foreign-travel-advice/mexico"))
    return js({
      details: {
        alert_status: ["avoid_all_but_essential_travel_to_parts"],
        parts: [
          {
            slug: "warnings-and-insurance",
            body: "<h2>Areas where FCDO advises against all but essential travel</h2><h3>State of Baja California</h3><p>FCDO advises against all but essential travel to Tijuana.</p><h3>State of Sinaloa</h3><p>FCDO advises against all but essential travel to the state of Sinaloa, except:</p><ul><li>the cities of Los Mochis and Mazatl\u00e1n</li></ul>",
          },
        ],
      },
    });
  if (u.includes("foreign-travel-advice/"))
    return js({
      details: {
        alert_status: u.endsWith("cuba")
          ? ["avoid_all_travel_to_whole_country"]
          : u.endsWith("ukraine")
            ? ["avoid_all_travel_to_parts"]
            : [],
      },
    });
  if (u.includes("foreign-travel-advice"))
    return js({
      links: {
        children: [
          ["Cuba", "FCDO advises against all travel to Cuba", 2],
          ["Ukraine", "", 400],
          ["Russia", "", 900],
          ["Israel", "", 300],
          ["Lebanon", "Update on Beirut airport", 30],
          ...Array.from({ length: 110 }, (_, i) => ["x" + i, "", 999]),
          ["Mexico", "", 500],
        ].map(([n, d, h], i) => ({
          base_path: "/foreign-travel-advice/" + n.toLowerCase(),
          public_updated_at: iso(N - h * H),
          details: {
            change_description: d,
            country: {
              name: n.startsWith("x")
                ? [
                    "France",
                    "Germany",
                    "Spain",
                    "Italy",
                    "Poland",
                    "Norway",
                    "Sweden",
                    "Finland",
                    "Denmark",
                    "Iceland",
                    "Ireland",
                    "Portugal",
                    "Greece",
                    "Turkey",
                    "Egypt",
                    "Libya",
                    "Algeria",
                    "Morocco",
                    "Tunisia",
                    "Mali",
                    "Niger",
                    "Chad",
                    "Sudan",
                    "Kenya",
                    "Uganda",
                    "Rwanda",
                    "Burundi",
                    "Zambia",
                    "Malawi",
                    "Angola",
                    "Namibia",
                    "Botswana",
                    "Ghana",
                    "Togo",
                    "Benin",
                    "Senegal",
                    "Gambia",
                    "Guinea",
                    "Liberia",
                    "Gabon",
                    "Cameroon",
                    "Yemen",
                    "Oman",
                    "Qatar",
                    "Kuwait",
                    "Iraq",
                    "Iran",
                    "Syria",
                    "Jordan",
                    "India",
                    "Nepal",
                    "Bhutan",
                    "China",
                    "Japan",
                    "Laos",
                    "Vietnam",
                    "Thailand",
                    "Malaysia",
                    "Indonesia",
                    "Philippines",
                    "Australia",
                    "Fiji",
                    "Tonga",
                    "Samoa",
                    "Canada",
                    "Mexico",
                    "Guatemala",
                    "Belize",
                    "Honduras",
                    "Nicaragua",
                    "Panama",
                    "Colombia",
                    "Ecuador",
                    "Peru",
                    "Bolivia",
                    "Chile",
                    "Argentina",
                    "Uruguay",
                    "Paraguay",
                    "Brazil",
                    "Guyana",
                    "Suriname",
                    "Venezuela",
                    "Haiti",
                    "Jamaica",
                    "Latvia",
                    "Estonia",
                    "Lithuania",
                    "Belarus",
                    "Romania",
                    "Bulgaria",
                    "Serbia",
                    "Croatia",
                    "Slovenia",
                    "Slovakia",
                    "Hungary",
                    "Austria",
                    "Switzerland",
                    "Belgium",
                    "Netherlands",
                    "Luxembourg",
                    "Malta",
                    "Cyprus",
                    "Georgia",
                    "Armenia",
                    "Azerbaijan",
                    "Kazakhstan",
                    "Mongolia",
                    "Somalia",
                    "Eritrea",
                  ][+n.slice(1)]
                : n,
            },
          },
        })),
      },
    });
  if (u.includes("pageviews/top"))
    return js({
      items: [
        {
          articles: [
            {
              article: "Cuba",
              views: u.includes(new Date(N - 864e5).toISOString().slice(0, 10).replace(/-/g, "/")) ? 288592 : 8631,
            },
            { article: "2026_United_States_attack_on_Cuba", views: 239004 },
          ],
        },
      ],
    });
  if (u.includes("wikidata"))
    return js({
      results: {
        bindings: [
          {
            hosLabel: { value: "Example President" },
            hogLabel: { value: "Q123" },
            formLabel: { value: "republic" },
            pop: { value: "9500000" },
          },
        ],
      },
    });
  if (u.includes("stat.ripe"))
    return js({
      data: {
        stats: Array.from({ length: 14 }, (_, i) => ({
          stats_date: new Date(N - (13 - i) * 864e5).toISOString().slice(0, 19),
          v4_prefixes_ris: i === 13 ? 700 : 1000 + i,
        })),
      },
    });
  if (u.includes("isc.sans")) return js({ status: "green" });
  if (u.includes("gdacs"))
    return js({
      features: [
        gd("EQ", 1, "Orange", "Earthquake in Japan", "Japan", 142.1, 40.8, 0.7),
        gd("FL", 2, "Green", "Flood in Indonesia", "Indonesia", 104, -2, 200),
        gd("DR", 3, "Orange", "Drought in Brazil", "Brazil", -55, -12, 2000),
        gd("TC", 4, "Red", "Tropical Cyclone GRANT-26", "Madagascar, Mauritius", 55, -17, 50),
        gd("WF", 5, "Green", "Forest fires in Australia", "Australia", 146, -36, 40),
      ],
    });
  if (u.includes("eonet"))
    return js({
      events: [
        {
          id: "1",
          title: "Prescribed Fire X, Texas",
          categories: [{ id: "wildfires" }],
          geometry: [{ type: "Point", date: iso(N - H), coordinates: [-95, 30] }],
        },
        {
          id: "2",
          title: "Tropical Cyclone Grant",
          categories: [{ id: "severeStorms" }],
          geometry: [
            [70, -12],
            [64, -14],
            [56, -17],
          ].map(c => ({
            type: "Point",
            date: iso(N - 5 * H),
            coordinates: c,
            magnitudeValue: 100,
            magnitudeUnit: "kts",
          })),
        },
        {
          id: "3",
          title: "Yasur Volcano, Vanuatu",
          categories: [{ id: "volcanoes" }],
          geometry: [{ type: "Point", date: iso(N - 30 * H), coordinates: [169.4, -19.5] }],
        },
      ],
    });
  if (u.includes("searchPosts") && decodeURIComponent(u).includes("emergency")) {
    const e = (d, site, title, about = "") => ({
      uri: "at://d/p/" + site,
      indexedAt: iso(N - d * 24 * H),
      record: { text: "news" },
      author: { handle: "x.bsky.social" },
      embed: { external: { uri: "https://" + site + "/story", title, description: about } },
    });
    return js({
      posts: [
        e(1, "apnews.com", "Wyoming governor declares state of emergency after cyberattacks on state agencies"),
        e(1.2, "wyofile.com", "Wyoming governor readies National Guard under cyberattack state of emergency"),
        e(1.1, "governor.wyo.gov", "Governor Gordon Announces State of Emergency in Wyoming Following Cyber Attacks"),
        e(
          14,
          "kcur.org",
          "Missouri governor declares state of emergency over escalating cyber threats",
          "The order remains in effect through March 31.",
        ),
        e(13, "stlpr.org", "Missouri declares state of emergency over cyber threats"),
        e(5, "cbc.ca", "Nunavut declares state of emergency in Rankin Inlet over power outages"),
        e(2, "oneblog.example", "Ohio declares state of emergency over <img src=x>"),
        e(2, "nj.gov", "New Jersey Declares State of Emergency ahead of storm"),
        e(0.3, "wfmz.com", "New Jersey lifts state of emergency after storm"),
      ],
    });
  }
  const eu = european(u) || national(u);
  if (eu) return js(eu);
  if (u.includes("api.weather.gc.ca"))
    return js({
      features: u.includes("orange")
        ? [
            {
              id: "e1",
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [-59.5, 47.5],
                    [-59, 47.5],
                    [-59, 47.9],
                    [-59.5, 47.5],
                  ],
                ],
              },
              properties: {
                alert_name_en: "Wreckhouse wind warning",
                status_en: "continued",
                province: "NL",
                feature_name_en: "Channel-Port aux Basques",
                publication_datetime: iso(N - H),
                expiration_datetime: iso(N + 9 * H),
                alert_text_en: "Winds of 140 km/h",
              },
            },
          ]
        : [],
    });
  if (u.includes("arcgis.com"))
    return js({
      features: [
        {
          attributes: {
            EVENT_NAME: "Kilgard Road",
            EVENT_TYPE: "Landslide",
            ORDER_ALERT_STATUS: "Order",
            ISSUING_AGENCY: "Sumas First Nation",
            MULTI_SOURCED_POPULATION: 300,
            MULTI_SOURCED_HOMES: 120,
            DATE_MODIFIED: N - 5 * 24 * H,
          },
          centroid: { x: -122.2, y: 49.05 },
        },
        {
          attributes: {
            EVENT_NAME: "Old one",
            EVENT_TYPE: "Fire",
            ORDER_ALERT_STATUS: "Order",
            DATE_MODIFIED: N - 900 * 24 * H,
          },
          centroid: { x: -122, y: 50 },
        },
      ],
    });
  if (u.includes("www.fema.gov"))
    return js({
      DisasterDeclarationsSummaries: [1, 2, 3].map(() => ({
        femaDeclarationString: "DR-9999-WY",
        disasterNumber: 9999,
        declarationType: "DR",
        declarationTitle: "SEVERE STORMS",
        declarationDate: iso(N - 20 * 24 * H),
        incidentBeginDate: iso(N - 90 * 24 * H),
        incidentEndDate: iso(N - 88 * 24 * H),
      })),
    });
  if (u.includes("api.weather.gov"))
    return js({
      features: u.includes("Extreme")
        ? [
            {
              geometry: null,
              properties: {
                id: "w1",
                event: "Blizzard Warning",
                areaDesc: "Northern Rockies; Glacier",
                sent: iso(N - 2 * H),
                expires: iso(N + 9 * H),
                headline: "Blizzard Warning issued",
                geocode: { UGC: ["MTZ001"] },
              },
            },
          ]
        : [],
    });
  if (u.includes("who.int"))
    return js({
      value: [
        {
          Title: "Nipah virus infection-India",
          OverrideTitle: "",
          PublicationDate: iso(N - 200 * H),
          UrlName: "2026-DON634",
        },
        {
          Title: "Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo",
          OverrideTitle: "",
          PublicationDate: iso(N - 50 * H),
          UrlName: "2026-DON636",
        },
      ],
    });
  if (u.includes("wikipedia")) {
    globalThis.wikiHits = (globalThis.wikiHits || 0) + 1;
    if (globalThis.wikiHits > (globalThis.wikiMax ?? 10))
      return { status: 429, headers: { "access-control-allow-origin": "*" }, body: "slow down" };
    if (/Current_events(&|$)/.test(decodeURIComponent(u)))
      return js({
        parse: {
          text: [0, 1, 2, 3, 4, 5, 6]
            .map(
              n =>
                `<div class="current-events-main"><div class="current-events-title"><span class="bday">${new Date(N - n * 864e5).toISOString().slice(0, 10)}</span></div>${wikiDay}</div>`,
            )
            .join(""),
        },
      });
    return js({ parse: { text: u.includes("List_of") ? wars : `<div class="current-events-main">${wikiDay}</div>` } });
  }
  if (u.includes("relatedTo=country/MX"))
    return js({
      data: [
        { code: "2558", name: "Sinaloa", attrs: { ne_region_id: "2711" } },
        { code: "2552", name: "Baja California", attrs: { ne_region_id: "2706" } },
      ],
    });
  if (u.includes("signals/raw/region"))
    return js({
      data: (u.includes("region/2552")
        ? [
            ["bgp", 3],
            ["ping-slash24", 400],
          ]
        : [
            ["bgp", 900],
            ["ping-slash24", 400],
          ]
      ).map(([datasource, n]) => ({
        datasource,
        from: Math.floor(N / 1000) - 172800,
        step: 900,
        values: Array.from({ length: 190 }, (_, i) => (i > 180 ? n * 0.5 : n + (i % 5))),
      })),
    });
  if (u.includes("entityCode=2558"))
    return js({
      data: [
        { code: "2558", name: "Sinaloa", attrs: { country_code: "MX", country_name: "Mexico", ne_region_id: "2711" } },
      ],
    });
  if (u.includes("entities/query"))
    return js({ data: [{ code: "4486", name: "Táchira", attrs: { country_code: "VE", country_name: "Venezuela" } }] });
  if (u.includes("outages/alerts"))
    return js({
      data: u.includes("country&")
        ? [
            al("country", "VE", "Venezuela", "bgp", 700, 1000, 2),
            al("country", "PR", "Puerto Rico", "merit-nt", 5, 25, 3),
            al("country", "FR", "France", "bgp", 900, 1000, 5),
            al("country", "FR", "France", "bgp", 1000, 1000, 4, "normal"),
          ]
        : [
            al("region", "4486", "Táchira", "ping-slash24", 125, 165, 2.1),
            al("region", "2558", "Sinaloa", "bgp", 300, 900, 1.5),
          ],
    });
  if (u.includes("cloudflarestatus.com/api/v2/summary"))
    return js({
      status: { indicator: "none", description: "All Systems Operational" },
      components: cfNames,
      incidents: [],
      scheduled_maintenances: [
        {
          name: "LOS (Lagos) on 2026-12-29",
          status: "in_progress",
          impact: "maintenance",
          scheduled_until: iso(N + H),
          shortlink: "https://www.cloudflarestatus.com/incidents/x",
        },
      ],
    });
  if (u.includes("status.aws.amazon.com/rss"))
    return {
      status: 200,
      contentType: "text/xml",
      headers: { "access-control-allow-origin": "*" },
      body:
        "<rss><channel>" +
        [
          ["Service is operating normally: [Resolved] Metrics issue", "connect-eu-central-1", N - 5 * H],
          ["Service impact: Metrics issue", "connect-eu-central-1", N - 9 * H],
          ["Service disruption: Increased Error Rates", "multipleservices-me-central-1", N - 90 * 24 * H],
        ]
          .map(
            ([t, g, d]) =>
              `<item><title><![CDATA[${t}]]></title><guid isPermaLink="false">https://status.aws.amazon.com/#${g}_${Math.floor(d / 1000)}</guid></item>`,
          )
          .join("") +
        "</channel></rss>",
    };
  if (u.includes("ocistatus.oraclecloud.com")) return js({ status: { indicator: "none" } });
  if (u.includes("mastodon.social/api/v1/trends/links"))
    return js([
      {
        url: "https://www.example.com/cuba",
        title: "US strikes Cuba as Havana cuts ties",
        language: "en",
        provider_name: "Example Times",
        published_at: iso(N - 5 * H),
        history: [{ accounts: "20" }, { accounts: "140" }],
      },
      { url: "javascript:alert(1)", title: "bad link", history: [] },
      {
        url: "https://old.example.com/a",
        title: "An old story from years ago",
        published_at: "2022-01-01",
        history: [{ accounts: "9" }],
      },
    ]);
  if (u.includes("unspecced.getTrends"))
    return js({
      trends: [
        {
          displayName: "Storm hits the West",
          category: "other",
          status: "hot",
          postCount: 812,
          startedAt: iso(N - 3 * H),
          link: "/profile/did:plc:abc/feed/xyz",
          description: "Users share pictures <b>of floods</b>.",
        },
        { displayName: "A film everyone hates", category: "entertainment", link: "/profile/did:plc:abc/feed/q" },
        { displayName: "Bad link", category: "politics", link: "javascript:alert(1)" },
      ],
    });
  if (u.includes("/api/v2/summary.json"))
    return js({
      status: {
        indicator: u.includes("twilio") ? "minor" : "none",
        description: u.includes("twilio") ? "Partially Degraded Service" : "All Systems Operational",
      },
      incidents: u.includes("twilio")
        ? [
            {
              name: "SMS delays to some networks",
              impact: "minor",
              started_at: iso(N - 2 * H),
              shortlink: "https://status.twilio.com/x",
            },
          ]
        : [],
      scheduled_maintenances: [],
    });
  if (u.includes("status.cloud.google")) return js([{ end: iso(N) }]);
  if (u.includes("getAuthorFeed")) return js({ feed: feeds[decodeURIComponent(u.match(/actor=([^&]+)/)[1])] || [] });
  if (u.includes("pentagon%20pizza")) {
    const old = u.includes("until");
    return js({
      posts: (old
        ? Array.from({ length: 30 }, (_, i) => 16 + i * 1.3)
        : [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 1.2, 1.4, ...Array(24).fill(2.5), 3.2, 3.4, 5, 9]
      ).map((d, i) => ({
        uri: "at://d/p/" + i,
        indexedAt: iso(N - d * 24 * H),
        record: { text: "pentagon pizza tracker" },
        author: { did: "d", handle: "x" },
      })),
    });
  }
  if (u.includes("gamma-api")) {
    if (!u.includes("geopolitics")) return js([]);
    const m = (q, p, v, d) => ({
      question: q,
      outcomes: '["Yes","No"]',
      outcomePrices: JSON.stringify(["" + p, "" + (1 - p)]),
      volume24hr: v,
      active: true,
      closed: false,
      endDate: iso(N + 40 * 24 * H),
      oneDayPriceChange: d,
    });
    const e = (t, v, ...ms) => ({
      id: t,
      slug: "x",
      title: t,
      volume24hr: v,
      endDate: iso(N + 40 * 24 * H),
      markets: ms,
    });
    return js([
      e("Will the U.S. invade Cuba in 2026?", 2574815, m("Will the U.S. invade Cuba in 2026?", 0.0355, 2e6, -0.02)),
      e(
        "Israel military action against Lebanon on...?",
        700354,
        m("Israel military action against Lebanon on December 30?", 0.92, 5e5, 0.11),
        m("x", 0.5, 1e3, 0),
      ),
      e(
        "Will China invade Taiwan by December 31, 2027?",
        272475,
        m("Will China invade Taiwan by December 31, 2027?", 0.08, 2e5, 0),
      ),
      e(
        "Israel x Iran ceasefire continues through...?",
        258807,
        m("Israel x Iran ceasefire continues through January 31, 2027?", 0.71, 2e5, -0.06),
      ),
      e("Russia x Ukraine Ceasefire by...?", 53137, m("Russia x Ukraine ceasefire by June 30, 2027?", 0.23, 5e4, 0.01)),
      e("Xi Jinping out before 2027?", 161647, m("x", 0.01, 1e5, 0)),
    ]);
  }
  if (u.includes("searchPosts"))
    return js({
      posts: Array.from({ length: +u.match(/limit=(\d+)/)[1] }, (_, i) => ({
        uri: "at://d/app.bsky.feed.post/" + i,
        indexedAt: iso(N - i * 4e4),
        record: { text: "Whole building shaking, everyone is outside #" + i },
        author: { did: "d", handle: "someone.bsky.social", displayName: "Someone " + i },
      })),
    });
  if (u.includes("noaa-scales")) return js({ 0: { R: { Scale: "0" }, S: { Scale: "0" }, G: { Scale: "1" } } });
  if (u.includes("rainviewer.com/public"))
    return js({ host: "https://tilecache.rainviewer.com", radar: { past: [{ path: "/v2/radar/x" }] } });
  if (u.endsWith("/v1/measurements")) return { ...js({ id: "z1" }), status: 202 };
  if (u.includes("/v1/measurements/"))
    return js({
      status: "finished",
      results: [
        ["JP", "Tokyo", 139.7, 35.7, 200],
        ["DE", "Frankfurt", 8.7, 50.1, 301],
        ["IL", "Tel Aviv", 34.8, 32.1, 0],
      ].map(([country, city, longitude, latitude, c]) => ({
        probe: { country, city, longitude, latitude },
        result: c
          ? { status: "finished", statusCode: c, timings: { total: 210 } }
          : { status: "failed", statusCode: null },
      })),
    });
  if (u.includes("me-south-1")) return null;
  if (/amazonaws|microsoft|oraclecloud|aliyuncs/.test(u))
    return { status: 200, headers: { "access-control-allow-origin": "*" }, body: "ok" };
  return null;
}
const RELAY = "https://relay.test";
/** The relay's replies, as relay/ would send them. */
function relayed(u) {
  const at = Date.now();
  const items = {
    news: {
      tamazuj: [
        { t: "At least 40 killed in clashes in Pibor", u: "https://www.radiotamazuj.org/en/pibor", d: at - 36e5 },
      ],
    },
    warnings: { FR: [{ k: "wind", sev: 3, areas: ["Gironde"], more: 0, from: at - 36e5, until: at + 864e5 }] },
    tsunami: { PAAQ: [] },
  }[u.split("/").pop()];
  return js({ at, sources: Object.fromEntries(Object.entries(items).map(([id, l]) => [id, { at, items: l }])) });
}
/** Turn the relay on in the copy of the site under test, the way config.js and index.html would. */
async function withRelay(p) {
  const change = (path, was, now) =>
    p.route(
      u => u.host.startsWith("localhost") && u.pathname === path,
      async r => {
        const res = await r.fetch();
        const body = await res.text();
        if (!was.test(body)) throw new Error(path + " has no place for the relay");
        await r.fulfill({ response: res, body: body.replace(was, now) });
      },
    );
  await change("/config.js", /RELAY = "[^"]*"/, `RELAY = "${RELAY}"`);
  await change("/", /connect-src 'self'/, `connect-src 'self' ${RELAY}`);
}
export async function open(o = {}) {
  globalThis.wikiHits = 0;
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const c = await b.newContext({
    viewport: o.size || { width: 1600, height: 950 },
    deviceScaleFactor: o.dpr || 1,
    hasTouch: !!o.touch,
  });
  const p = await c.newPage();
  p.on("domcontentloaded", () => (globalThis.wikiHits = 0)); // the limit is for one visit, and a test may reload the page
  const errs = [];
  p.on("pageerror", e => errs.push("PAGE " + e.message));
  p.on("console", m => {
    if (["error", "warning"].includes(m.type()) && !/ERR_FAILED|GPU stall|GL Driver/.test(m.text()))
      errs.push(m.type() + " " + m.text().slice(0, 300));
  });
  if (o.flat)
    await p.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...x) {
        return /webgl/.test(t) ? null : real.call(this, t, ...x);
      };
    });
  if (!o.splash) await p.addInitScript(() => sessionStorage.setItem("seen", "1"));
  let sock;
  await p.routeWebSocket(/jetstream/, w => {
    sock = w;
  });
  await p.route(
    u => !u.href.startsWith("http://localhost"),
    r => {
      if (o.offline) return r.abort();
      if (r.request().url().startsWith(RELAY))
        return o.relay === "up" ? r.fulfill(relayed(r.request().url())) : r.abort();
      const a = answer(r.request().url());
      return a ? r.fulfill(a) : r.abort();
    },
  );
  if (o.relay) await withRelay(p);
  await p.goto(`http://localhost:${port}/`, o.splash ? { waitUntil: "commit" } : {});
  await p.waitForTimeout(o.wait || 6000);
  return { b, p, errs, send: x => sock.send(JSON.stringify(x)) };
}
export const done = () => srv.close();
