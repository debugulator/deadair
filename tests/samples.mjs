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
