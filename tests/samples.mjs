// Replies in the shapes that European governments send, copied from their live feeds or their documentation and shortened. Used by the logic and browser tests.
const H = 36e5;
const iso = t => new Date(t).toISOString();
const box = (x, y, s = 0.2) => [
  [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y],
  ],
];
const day = (t, tz) => new Date(t).toLocaleDateString("sv", { timeZone: tz });

/** The reply for an address, or undefined when it isn't one of these. quiet gives the reply for a day without warnings. */
export function european(u, quiet = false, N = Date.now()) {
  const q = x => (quiet ? [] : x);
  const dwd = (id, place, state, event, severity, x, y) => ({
    id,
    geometry: { type: "Polygon", coordinates: box(x, y) },
    properties: {
      EVENT: event,
      SEVERITY: severity,
      AREADESC: place,
      GC_STATE: state,
      SENT: iso(N - H),
      EXPIRES: iso(N + 6 * H),
      DESCRIPTION: "Es treten orkanartige Böen auf.",
    },
  });
  if (u.includes("maps.dwd.de"))
    return {
      features: q([
        dwd("a", "Kreis Harz", "ST", "ORKANARTIGE BÖEN", "Severe", 10.8, 51.8),
        dwd("b", "Kreis Mansfeld", "ST", "ORKANARTIGE BÖEN", "Severe", 11.2, 51.6),
        dwd("c", "Kreis Oberallgäu", "BY", "EXTREM HEFTIGER STARKREGEN", "Extreme", 10.2, 47.5),
      ]),
    };
  if (u.includes("flood-monitoring/id/floodAreas")) return { items: { lat: 54.19, long: -3.09 } };
  if (u.includes("flood-monitoring/id/floods"))
    return {
      items: q([
        {
          description: "Dragley Beck at Ulverston",
          severityLevel: 2,
          floodAreaID: "011FWFNC31C",
          floodArea: { county: "Westmorland and Furness" },
          message: "River levels are high.\n\nFlooding is expected.",
          timeRaised: iso(N - 2 * H).slice(0, 19),
        },
        { description: "Now over", severityLevel: 4, floodAreaID: "x", timeRaised: iso(N).slice(0, 19) },
      ]),
    };
  if (u.includes("nl-alert"))
    return {
      data: q([
        {
          id: "n1",
          message:
            "Brand met rook in Gorredijk De Kalkovens. Blijf uit de rook. *** Fire and smoke Gorredijk. Stay out of the smoke.",
          start_at: iso(N - H),
          stop_at: iso(N + H),
          area: ["53.01,6.05 53.02,6.07 53.03,6.06"],
        },
        { id: "n2", message: "Dit bericht is een test.", start_at: iso(N - H), area: ["52,5 52,6 53,5"] },
        {
          id: "n3",
          message: "De situatie met de brand is weer veilig in Assen.",
          start_at: iso(N - H),
          area: ["52,5"],
        },
        { id: "n4", message: "Brand met rook in Tzum.", start_at: iso(N - 30 * 24 * H), area: ["52,5"] },
      ]),
    };
  if (u.includes("metalerts"))
    return {
      features: q([
        {
          geometry: { type: "Polygon", coordinates: box(5.3, 60.3) },
          when: { interval: [iso(N + 2 * H), iso(N + 20 * H)] },
          properties: {
            id: "m1",
            area: "Vestland",
            riskMatrixColor: "Red",
            geographicDomain: "land",
            eventAwarenessName: "Extreme rain",
            description: "Very heavy rain.",
          },
        },
        {
          geometry: { type: "Polygon", coordinates: box(3, 60) },
          properties: { id: "m2", area: "A5", riskMatrixColor: "Orange", geographicDomain: "marine", event: "icing" },
        },
      ]),
    };
  if (u.includes("CountyOverview"))
    return [
      { Id: "46", Name: "Vestland", HighestActivityLevel: quiet ? "1" : u.includes("/flood/") ? "4" : "2" },
      { Id: "11", Name: "Rogaland", HighestActivityLevel: "1" },
    ];
  if (u.includes("RegionSummary"))
    return [{ Name: "Lyngen", AvalancheWarningList: [{ DangerLevel: quiet ? "2" : "4" }] }];
  if (u.includes("smhi.se"))
    return [
      {
        event: { en: "Wind", sv: "Vind" },
        warningAreas: q([
          {
            id: 1,
            warningLevel: { code: "ORANGE" },
            areaName: { en: "Skåne County" },
            published: iso(N - H),
            approximateEnd: iso(N + 9 * H),
            area: { geometry: { type: "Polygon", coordinates: box(13.5, 55.8) } },
            descriptions: [{ text: { en: "Very strong gusts." } }],
          },
          { id: 2, warningLevel: { code: "YELLOW" }, areaName: { en: "Baltic" }, area: { geometry: {} } },
        ]),
      },
    ];
  if (u.includes("vmaapi.sr.se"))
    return {
      alerts: q([
        {
          identifier: "S1",
          status: "Actual",
          msgType: "Alert",
          sent: iso(N - H),
          info: [
            {
              language: "sv-SE",
              description: "Viktigt meddelande till allmänheten.",
              expires: iso(N + H),
              area: [{ areaDesc: "Hallands län" }],
            },
          ],
        },
        { identifier: "S2", status: "Test", sent: iso(N), info: [{ description: "TEST", area: [] }] },
      ]),
    };
  if (u.includes("met.ie"))
    return q([
      {
        capId: "ie1",
        type: "Wind",
        level: "Orange",
        headline: "Status Orange - Wind warning for Cork, Kerry",
        description: "Storm force gusts.",
        issued: iso(N - H),
        expiry: iso(N + 9 * H),
      },
      { capId: "ie2", type: "Rain", level: "Yellow", headline: "Rain warning for Mayo", expiry: iso(N + H) },
    ]);
  if (u.includes("zamg.at"))
    return {
      features: q([
        {
          properties: {
            warnid: "w1",
            wtype: 3,
            wlevel: 3,
            start: String(Math.floor(N / 1000) - 3600),
            end: String(Math.floor(N / 1000) + 36000),
            gemeinden: ["70101", "80203"],
          },
        },
        { properties: { warnid: "w2", wtype: 1, wlevel: 1, end: String(Math.floor(N / 1000) + 99), gemeinden: [] } },
      ]),
    };
  if (u.includes("distrits-islands"))
    return { data: [{ idAreaAviso: "PTO", local: "Porto", latitude: "41.1580", longitude: "-8.6294" }] };
  if (u.includes("ipma.pt"))
    return [
      { idAreaAviso: "PTO", awarenessLevelID: "green", awarenessTypeName: "Nevoeiro" },
      ...q([
        {
          idAreaAviso: "PTO",
          awarenessLevelID: "orange",
          awarenessTypeName: "Agitação Marítima",
          text: "Ondas de noroeste com 5 metros.",
          startTime: iso(N - H).slice(0, 19),
          endTime: iso(N + 9 * H).slice(0, 19),
        },
      ]),
    ];
  if (u.includes("warningsmeteo"))
    return quiet
      ? { message: "Brak ostrzeżeń meteorologicznych" }
      : [
          {
            id: "p1",
            nazwa_zdarzenia: "Silny wiatr",
            stopien: "3",
            obowiazuje_do: iso(N + 9 * H)
              .slice(0, 19)
              .replace("T", " "),
            opublikowano: iso(N - H)
              .slice(0, 19)
              .replace("T", " "),
            tresc: "Prognozuje się wystąpienie silnego wiatru.",
            teryt: ["2201", "2202"],
          },
        ];
  if (u.includes("warningshydro"))
    return [{ numer: "72", stopień: "-1", zdarzenie: "Susza hydrologiczna", data_do: "9999-12-31 23:59:59" }];
  if (u.includes("api.github.com/repos/pcm-dpc"))
    return { files: [{ filename: `files/preview/${day(N, "Europe/Rome").replaceAll("-", "")}_1401_domani.png` }] };
  if (u.includes("raw.githubusercontent.com/pcm-dpc")) {
    const none = "<p>Oggi:<br/><b>ASSENZA DI FENOMENI SIGNIFICATIVI PREVEDIBILI / NESSUNA ALLERTA</b> </p>";
    return {
      date: iso(N),
      today: {
        html_descrition: quiet
          ? none
          : "<p>Oggi:<br/><b>ELEVATA CRITICITA' PER RISCHIO IDRAULICO / ALLERTA ROSSA:</b><br /><b>Emilia Romagna</b>: Pianura ferrarese, Costa romagnola<br /><b>ORDINARIA CRITICITA' PER RISCHIO TEMPORALI / ALLERTA GIALLA:</b><br /><b>Lazio</b>: Bacino Medio Tevere<br /></p>",
      },
      tomorrow: { html_descrition: none },
    };
  }
}

/** What the weather services say about one spot: Seattle for the US, Berlin's forecast for everywhere else. */
export function spot(u, N = Date.now()) {
  if (u.includes("api.weather.gov/points/"))
    return {
      properties: {
        cwa: "SEW",
        forecast: "https://api.weather.gov/gridpoints/SEW/125,68/forecast",
        timeZone: "America/Los_Angeles",
        relativeLocation: { properties: { city: "Seattle", state: "WA" } },
      },
    };
  if (u.includes("/gridpoints/")) {
    const from = Math.floor(N / (12 * H)) * 12 * H + 2 * H; // 6 AM and 6 PM in Seattle's winter
    return {
      properties: {
        periods: [-1, 0, 1, 2, 3, 4].map(i => {
          const start = from + i * 12 * H;
          const day = new Date(start).getUTCHours() === 14;
          return {
            name: "x",
            startTime: iso(start),
            endTime: iso(start + 12 * H),
            isDaytime: day,
            temperature: day ? 47 : 40,
            probabilityOfPrecipitation: { value: i % 2 ? 90 : null },
            shortForecast: i % 2 ? "Light Rain then Cloudy" : "Mostly Cloudy",
          };
        }),
      },
    };
  }
  if (u.includes("alerts/active?point=") || u.includes("alerts/active?area=")) {
    const alert = (id, event, severity, areaDesc, hours, office = "SEW") => ({
      geometry: null,
      properties: {
        id,
        event,
        severity,
        areaDesc,
        onset: iso(N - H),
        ends: hours ? iso(N + hours * H) : null,
        expires: iso(N + 5 * H),
        parameters: { AWIPSidentifier: ["XXX" + office] },
      },
    });
    const own = alert("a1", "Coastal Flood Advisory", "Minor", "Everett and Vicinity; Seattle and Vicinity", 18);
    return {
      features: u.includes("point=")
        ? [own]
        : [
            own,
            alert("a2", "Flood Watch", "Severe", "Mason, WA", 33),
            alert("a3", "Wind Advisory", "Moderate", "Foothills of Central King County", 1),
            alert("a4", "Wind Advisory", "Moderate", "San Juan County; Island County", 3),
            alert("a5", "Blizzard Warning", "Extreme", "Somewhere near Spokane", 9, "OTX"),
            alert("a6", "Frost Advisory", "Minor", "Already over", -1),
          ],
    };
  }
  if (u.includes("locationforecast"))
    return {
      properties: {
        timeseries: Array.from({ length: 60 }, (_, i) => ({
          time: iso(Math.floor(N / H) * H + i * H),
          data: {
            instant: { details: { air_temperature: 5 + (i % 7) } },
            next_1_hours: { summary: { symbol_code: i === 3 ? "heavyrain" : "partlycloudy_day" } },
          },
        })),
      },
    };
  if (u.includes("maxradiuskm="))
    return {
      features: [
        ["1 km E of White Center, Washington", 1.61, 19, -122.34, 47.52],
        ["17 km SE of Carbonado, Washington", 1.72, 87, -121.9, 46.97],
      ].map(([place, mag, h, lon, lat]) => ({
        properties: { type: "earthquake", place, mag, time: N - h * H, url: "https://earthquake.usgs.gov/x" },
        geometry: { coordinates: [lon, lat, 10] },
      })),
    };
}

/** The same for the national services outside Europe, and the Red Cross. */
export function national(u, quiet = false, N = Date.now()) {
  const q = x => (quiet ? [] : x);
  const local = (t, h) =>
    iso(t + h * H)
      .slice(0, 16)
      .replace("T", " ");
  if (u.includes("inmet.gov.br")) {
    const one = (id, id_severidade, descricao, o) => ({
      id,
      id_aviso: 1,
      id_severidade,
      descricao,
      inicio: local(N - H, -3),
      fim: local(N + 5 * H, -3),
      encerrado: false,
      estados: "Tocantins,Pará",
      poligono: JSON.stringify({ type: "Polygon", coordinates: box(-49, -8, 4) }),
      ...o,
    });
    return {
      hoje: q([
        one(1, 8, "Onda de Calor"),
        one(2, 7, "Tempestade"),
        one(3, 6, "Chuvas Intensas"),
        one(4, 8, "Vendaval", { fim: local(N - H, -3) }),
        one(5, 8, "Vendaval", { encerrado: true }),
      ]),
      futuro: q([one(6, 8, "Onda de Calor", { inicio: local(N + 6 * H, -3), fim: local(N + 29 * H, -3) })]), // tomorrow's copy
    };
  }
  if (u.includes("jma.go.jp")) {
    const one = (code, status, areaCode, o) => ({
      reportDatetime: iso(N - H),
      warning: { class10Items: [{ areaCode, kinds: [{ ...(code && { code }), status }] }] },
      ...o,
    });
    return [
      one("06", quiet ? "解除" : "継続", "020010"),
      one("06", quiet ? "解除" : "発表", "050010"),
      one("33", quiet ? "解除" : "発表", "471010"),
      one("03", "発表", "130010"), // level 3 of 5
      one("43", "解除", "130010"), // lifted
      one("35", "継続", "130010", { reportDatetime: iso(N - 30 * 24 * H) }), // forgotten
      one("", "発表警報・注意報はなし", "130010"),
    ];
  }
  if (u.includes("weather.gov.hk"))
    return quiet
      ? {}
      : {
          WTCSGNL: {
            name: "Tropical Cyclone Warning Signal",
            code: "TC8NE",
            type: "No. 8 Northeast Gale or Storm Signal",
            actionCode: "ISSUE",
            issueTime: iso(N - H),
          },
          WRAIN: {
            name: "Rainstorm Warning Signal",
            code: "WRAINA",
            type: "Amber",
            actionCode: "ISSUE",
            issueTime: iso(N - H),
          },
          WL: { name: "Landslip Warning", code: "WL", actionCode: "CANCEL", issueTime: iso(N - H) },
        };
  const fire = (category, title) => ({
    geometry: { type: "Point", coordinates: [150.72, -32.98] },
    properties: {
      title,
      category,
      guid: "https://incidents.rfs.nsw.gov.au/api/v1/incidents/" + title.length,
      pubDate: "30/12/2026 3:03:00 AM",
      description: `ALERT LEVEL: ${category} <br />COUNCIL AREA: Singleton <br />STATUS: Out of control <br />SIZE: 500 ha`,
    },
  });
  if (u.includes("rfs.nsw.gov.au"))
    return {
      features: [
        ...q([fire("Emergency Warning", "Broad Arm")]),
        fire("Advice", "Small fire"),
        fire("Not Applicable", "Other"),
      ],
    };
  if (u.includes("emergency.vic.gov.au")) {
    const one = (feedType, category1, name, o) => ({
      geometry: { type: "Point", coordinates: [143.78, -37.79] },
      properties: {
        feedType,
        category1,
        name,
        id: name,
        category2: "Fire",
        cap: { event: "Bushfire" },
        location: "Dereel",
        updated: iso(N - H),
        action: "Leave now",
        ...o,
      },
    });
    return {
      features: [
        ...q([one("warning", "Watch and Act", "Watch and Act")]),
        one("warning", "Advice", "Advice"),
        one("incident", "Tree Down", "Tree Down"),
      ],
    };
  }
  if (u.includes("emergency.wa.gov.au")) {
    const one = (type, o) => ({
      id: type,
      "warning-type": type,
      location: { latitude: -34.01, longitude: 118.42, value: "Toompup, Western Australia" },
      "published-date-time": iso(N - H),
      "alert-line": "<p>There is a <b>fire</b>.</p>",
      "cap-urgency": "Immediate - act now",
      ...o,
    });
    return {
      warnings: [
        ...q([one("Hazmat General Warning"), one("Bushfire Emergency Warning")]),
        one("Bushfire Advice"),
        one("Heatwave Advice"),
      ],
    };
  }
  if (u.includes("geonet.org.nz")) {
    const one = (volcanoTitle, level) => ({
      geometry: { coordinates: [177.18, -37.52] },
      properties: { volcanoID: volcanoTitle, volcanoTitle, level, acc: "Yellow", activity: "Moderate unrest." },
    });
    return { features: [one("White Island", quiet ? 0 : 2), one("Ruapehu", 1)] };
  }
  if (u.includes("goadmin.ifrc.org")) {
    const one = (id, name, type, iso2, o, ...reports) => ({
      id,
      name,
      dtype: { name: type },
      countries: [{ iso: iso2 }],
      disaster_start_date: new Date(N - 4 * 24 * H).toISOString().slice(0, 10) + "T00:00:00Z",
      ifrc_severity_level: 0,
      field_reports: reports.map(r => ({ contacts: [{ name: "A Person", phone: "+255 1" }], ...r })),
      ...o,
    });
    return {
      count: 9,
      results: q([
        one(
          8225,
          "TZA: Flood - 12-2026 - Kagera Kyerwa Flood response ",
          "Flood",
          "TZ",
          {},
          { num_dead: 5, gov_num_dead: 13, num_affected: 445 },
        ),
        one(
          8220,
          "CODE: Flood - 12-2026 - The December 23 floods in the city of Kinshasa in the DRC",
          "Flood",
          "CD",
          {},
          { num_dead: 17 },
        ),
        one(
          8217,
          "CODE: Flood - 12-2026 - Floods in the city of Kinshasa in the Democratic Republic of Congo",
          "Flood",
          "CD",
          {},
          { num_dead: 20 },
        ),
        one(
          8199,
          "PRY: Others - 12-2026 - Severe Storm Py 08/12/2026",
          "Other",
          "PY",
          {},
          { num_dead: null, num_injured: -4 },
        ),
        one(8185, "Mozambique Drought EAP", "Drought", "MZ"),
        one(
          8207,
          "DOM: Epidemic - 12-2026 - República Dominicana: Alerta Inminente de Brote de Dengue",
          "Epidemic",
          "DO",
        ),
        one(8158, "NGA: Other - 11-2026 - Electoral Violence", "Other", "NG"),
        one(8000, "KEN: Flood - 10-2026 - Long ago", "Flood", "KE", { disaster_start_date: iso(N - 60 * 24 * H) }),
        one(8001, "Two countries at once", "Flood", "KE", { countries: [{ iso: "KE" }, { iso: "UG" }] }),
      ]),
    };
  }
}

/* What the relay's sources send */
export const rss = () => `<?xml version="1.0"?><rss><channel><title>Radio Tamazuj</title>
<item><title>Opinion&#124; Kiir&#8217;s fee &amp;amp; a test</title><link>https://www.radiotamazuj.org/en/a</link><pubDate>Tue, 29 Dec 2026 11:08:50 +0000</pubDate><content:encoded><![CDATA[<title>Not this</title>]]></content:encoded></item>
<item><title><![CDATA[MSF suspends <b>activities</b> in Boma]]></title><link>https://www.radiotamazuj.org/en/b</link><pubDate>Tue, 29 Dec 2026 10:20:06 +0000</pubDate></item>
<item><title>Only a date</title><link>https://www.radiotamazuj.org/en/c</link><pubDate>Dec 29, 2026</pubDate></item>
<item><title>Somebody else's page</title><link>https://evil.test/radiotamazuj.org</link><pubDate>Tue, 29 Dec 2026 10:20:06 +0000</pubDate></item>
<item><title>A script</title><link>javascript:alert(1)</link><pubDate>Tue, 29 Dec 2026 10:20:06 +0000</pubDate></item>
<item><title>No date</title><link>https://www.radiotamazuj.org/en/d</link></item></channel></rss>`;
export function alarm(now) {
  const one = (level, type, area, o = {}) => ({
    uuid: "x",
    alert: {
      status: "Actual",
      msgType: "Alert",
      sent: new Date(now - 36e5).toISOString(),
      ...o.alert,
      info: [
        { language: "fr-FR", event: "Vigilance" },
        {
          language: "en-GB",
          onset: new Date(now - 36e5).toISOString(),
          expires: new Date(now + 36e5).toISOString(),
          area: [{ areaDesc: area }],
          parameter: [
            { valueName: "awareness_level", value: `${level}; colour; Severe` },
            { valueName: "awareness_type", value: `${type}; words` },
          ],
          ...o.info,
        },
      ],
    },
  });
  return JSON.stringify({
    warnings: [
      one(4, 1, "Gironde"),
      one(4, 1, "Landes"),
      one(3, 12, "Vendée"),
      one(2, 1, "Paris"),
      one(4, 1, "Over", { info: { expires: new Date(now - 1).toISOString() } }),
      one(4, 1, "Cancelled", { alert: { msgType: "Cancel" } }),
      one(4, 1, "Clear", { info: { responseType: ["AllClear"] } }),
      one(4, 1, "Test", { alert: { status: "Test" } }),
      { uuid: "y" },
    ],
  });
}
export const atom = (level, at) =>
  `<feed xmlns:geo="http://www.w3.org/2003/01/geo/wgs84_pos#"><title>Tsunami</title><entry><title>95 miles S of Sand Point, Alaska</title><updated>${new Date(at).toISOString()}</updated><geo:lat>54.200</geo:lat><geo:long>-160.100</geo:long><summary type="xhtml"><div><strong>Category:</strong> ${level}<br/><strong>Preliminary Magnitude:</strong> 7.8(Mw)</div></summary></entry></feed>`;
