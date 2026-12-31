import { html } from "../core/html.js";
import { ext } from "./parts.js";
import { OUTLETS, PAPERS, RELAY } from "../config.js";
import { D, HEALTH } from "../core/state.js";
import { stamp } from "../core/time.js";

const often = s =>
  s < 90
    ? "Every minute"
    : s < 3600
      ? `Every ${Math.round(s / 60)} minutes`
      : s < 5400
        ? "Every hour"
        : `Every ${Math.round(s / 3600)} hours`;
/** Where the data comes from and how often. The times are read from the feeds as they're set up, so this can't go out of date. */
function fresh() {
  const by = new Map();
  const feeds = Object.entries(HEALTH)
    .filter(([id]) => id !== "news" && id !== "blueprint" && id !== "travel")
    .map(([, h]) => h)
    .filter(h => h.every) // the rest are calculations that failed
    .sort((a, b) => a.every - b.every);
  for (const h of feeds) {
    const k = often(h.every);
    by.set(k, [...(by.get(k) || []), h.name]);
  }
  const plan = D.blueprint?.updated;
  return html`<h3>How it stays up to date</h3>
    <p>
      There are two routes. Almost everything live is fetched by your own browser, straight from each source, while the
      page is open. A few slow-moving files are prepared by GitHub.
    </p>
    <p><b>Fetched by your browser</b></p>
    <table class="tbl vs">
      <tr>
        <td>As they're posted</td>
        <td>Live headlines (Bluesky)</td>
      </tr>
      ${[...by].map(
        ([k, l]) =>
          html`<tr>
            <td>${k}</td>
            <td>${l.join(", ")}</td>
          </tr>`,
      )}
      <tr>
        <td>When you open something</td>
        <td>Country background, internet routes, regional signals, public posts, satellite layers and site checks</td>
      </tr>
    </table>
    <p>
      Ratings, stories and the briefing are worked out in your browser each time new data arrives. Nothing is collected
      while the page is closed. Feeds also rest while the tab is in the background, except the ones alerts need, if you
      have alerts on. A few things are kept on this device to save time, such as older days of news and travel warnings.
    </p>
    <p><b>Prepared by GitHub</b></p>
    <table class="tbl vs">
      <tr>
        <td>Every six hours, and whenever the site's code changes</td>
        <td>
          Deaths by region (Uppsala), Project 2025 goals, and US and Canadian travel warnings. Browsers aren't allowed
          to read these sources directly.
        </td>
      </tr>
      <tr>
        <td>Only when the code changes</td>
        <td>The site itself, map borders, place names, airports and nuclear plants</td>
      </tr>
    </table>
    <p>
      If one of those sources is down, the last good copy stays. This copy of the site was published
      ${stamp(Date.parse(document.lastModified))}.${plan ? ` The Project 2025 list was last updated by its authors on ${new Date(plan + "T12:00Z").toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" })}.` : ""}
    </p>`;
}
export const about = () =>
  html`<p>
      <strong>This isn't an official warning service.</strong> Feeds can be late, wrong or missing. In an emergency,
      follow your local authorities.
    </p>
    <p>From ${ext("https://radiozaza.com", "Radio Za-Za")}.</p>
    ${fresh()}
    <h3>Disasters</h3>
    <p>
      ${ext("https://earthquake.usgs.gov", "USGS")}, ${ext("https://www.gdacs.org", "GDACS")} (European Commission and
      UN), ${ext("https://eonet.gsfc.nasa.gov", "NASA EONET")},
      ${ext("https://www.weather.gov", "US National Weather Service")},
      ${ext("https://www.who.int/emergencies/disease-outbreak-news", "WHO")} and
      ${ext("https://www.swpc.noaa.gov", "NOAA")}. Planned burns are left out.
    </p>
    <h3>United States and Canada</h3>
    <p>
      ${ext("https://www.fema.gov/about/openfema", "OpenFEMA")} for federal disaster declarations, the National Weather
      Service for evacuations, 911 outages and other civil alerts, ${ext("https://weather.gc.ca", "Environment Canada")}
      for orange and red warnings, and ${ext("https://www.emergencyinfobc.gov.bc.ca", "Emergency Info BC")} for
      evacuation orders.
    </p>
    <p>
      Nobody publishes a full list of states of emergency declared by governors and premiers. Software finds those in
      news articles and government pages linked on Bluesky, and only lists one when a trusted site or two separate sites
      report it. Some will be missed. This product uses the FEMA OpenFEMA API, but is not endorsed by FEMA.
    </p>
    <h3>Europe</h3>
    <p>
      Official warnings at the two highest levels from the ${ext("https://www.nl-alert.nl", "Netherlands")},
      ${ext("https://www.dwd.de", "Germany")}, ${ext("https://www.gov.uk/check-flooding", "England")} (Environment
      Agency flood data, Open Government Licence), ${ext("https://www.smhi.se", "Sweden")}, Norway
      (${ext("https://www.met.no", "MET")} and ${ext("https://www.varsom.no", "Varsom")}),
      ${ext("https://www.met.ie", "Ireland")}, ${ext("https://www.geosphere.at", "Austria")},
      ${ext("https://www.ipma.pt", "Portugal")}, ${ext("https://meteo.imgw.pl", "Poland")} (source: IMGW-PIB) and
      ${ext("https://www.protezionecivile.gov.it", "Italy")} (CC BY 4.0). Other countries publish warnings too, but
      don’t let a web page read them, so quiet elsewhere in Europe doesn’t mean that no warning is in force.
    </p>
    <h3>Asia, Oceania and South America</h3>
    <p>
      Warnings at the highest levels from ${ext("https://alertas2.inmet.gov.br", "Brazil")} (INMET), the
      ${ext("https://www.jma.go.jp/bosai/warning/#lang=en", "Japan Meteorological Agency")} (grouped and shortened here;
      its own page is the official one) and the ${ext("https://www.hko.gov.hk/en/", "Hong Kong Observatory")}. Bushfire
      and emergency warnings from ${ext("https://www.rfs.nsw.gov.au", "New South Wales")},
      ${ext("https://emergency.vic.gov.au", "Victoria")} and
      ${ext("https://www.emergency.wa.gov.au", "Western Australia")}. Volcano alert levels from New Zealand’s
      ${ext("https://www.geonet.org.nz", "GeoNet")}, with thanks to its sponsors.
    </p>
    <h3>Smaller emergencies</h3>
    <p>
      Disasters that ${ext("https://go.ifrc.org", "Red Cross and Red Crescent")} societies reported in the past 30 days,
      with the deaths and people affected that they give. Plans and appeals for something that hasn’t happened yet are
      left out.
    </p>
    ${
      RELAY
        ? html`<p>
            Orange and red warnings for 29 more countries come from ${ext("https://meteoalarm.org", "MeteoAlarm")},
            provided by the EUMETNET members (CC BY 4.0) and shortened here. Time delays between this site and
            MeteoAlarm are possible, so use MeteoAlarm or the national service for the latest. Tsunami warnings come
            from the ${ext("https://www.tsunami.gov", "US Tsunami Warning Centers")}. All of these arrive through a
            relay, and are missing when it’s down.
          </p>`
        : ""
    }
    <h3>Conflict and incidents</h3>
    <p>
      ${ext("https://en.wikipedia.org/wiki/Portal:Current_events", "Wikipedia's current events")} and
      ${ext("https://en.wikipedia.org/wiki/List_of_ongoing_armed_conflicts", "list of armed conflicts")} (CC BY-SA 4.0),
      plus headlines posted by news organisations on Bluesky. Software reads each headline to work out the place and
      type, and it sometimes gets them wrong. The same software works out who acted against whom, and every link lists
      the reports behind it. Counting a government's actions isn't a judgment about who is right.
    </p>
    <h3>Breaking stories</h3>
    <p>
      Posts from ${Object.keys(OUTLETS).length} newsrooms and agencies on Bluesky, plus headlines from
      ${Object.keys(PAPERS).length} local newsrooms’ own sites, grouped by the words and places they share. A place that
      many cover at once becomes one rolling story. What people are sharing comes from
      ${ext("https://mastodon.social/explore/links", "Mastodon")} and ${ext("https://bsky.app", "Bluesky")}.
    </p>
    <h3>Status pages</h3>
    <p>
      Cloud regions are tested from your browser and compared with what AWS, Oracle and Cloudflare publish about
      themselves. Azure and Alibaba don't let web pages read theirs.
    </p>
    <h3>How serious</h3>
    <p>
      Severe means a red GDACS alert, a magnitude 7 or higher earthquake, an event with 40 or more deaths, or a tornado,
      flash flood or tsunami warning. Serious means an orange alert, magnitude 5.8 or higher, 10 or more deaths, or a
      coup, an invasion, or an attack by another country outside a war already under way. How many newsrooms cover
      something never makes it more serious. It only shows how well supported it is.
    </p>
    <h3>Regions</h3>
    <p>
      Borders from ${ext("https://www.naturalearthdata.com", "Natural Earth")}. Where control is disputed, the outline
      is dashed and the region's page says so. Regional deaths from the
      ${ext("https://ucdp.uu.se", "Uppsala Conflict Data Program")} candidate events (CC BY 4.0), refreshed every month
      by its authors.
    </p>
    <h3>Project 2025</h3>
    <p>
      Goals and their status from the volunteer-run
      ${ext("https://www.project2025.observer/en", "Project 2025 Tracker")}, and totals from the
      ${ext("https://progressivereform.org/tracking-trump-2/project-2025-executive-action-tracker/", "Center for Progressive Reform")}.
      Only the goals that fit the five warning signs count towards the US rating.
    </p>
    <h3>Official warnings and background</h3>
    <p>
      Travel warnings from the ${ext("https://travel.state.gov", "US State Department")}, the
      ${ext("https://www.gov.uk/foreign-travel-advice", "UK Foreign Office")} (Open Government Licence) and
      ${ext("https://travel.gc.ca", "Global Affairs Canada")} (Open Government Licence, Canada). Country background from
      ${ext("https://www.wikidata.org", "Wikidata")}. Reading spikes from ${ext("https://wikimedia.org", "Wikimedia")}.
      Internet routes from ${ext("https://stat.ripe.net", "RIPEstat")}. Watchlist suggestions name the body that wrote
      each list.
    </p>
    <h3>From space and on the ground</h3>
    <p>
      Satellite layers from ${ext("https://earthdata.nasa.gov/gibs", "NASA GIBS")}. Nuclear plant locations from the
      World Resources Institute's
      ${ext("https://datasets.wri.org/datasets/global-power-plant-database", "Global Power Plant Database")} (CC BY 4.0,
      last updated 2021).
    </p>
    <h3>Analysis</h3>
    <p>
      The briefing and ratings come from fixed rules, not from AI or an analyst.
      <button class="pin" data-do="how">See how ratings work</button>. Betting odds come from
      ${ext("https://polymarket.com", "Polymarket")} and are here for information, not as a suggestion to bet. The pizza
      index is a joke with a chart.
    </p>
    <h3>Internet</h3>
    <p>
      ${ext("https://ioda.inetintel.cc.gatech.edu", "IODA")} at Georgia Tech detects drops by country and region.
      Copyright Georgia Tech Research Corporation. ${ext("https://www.cloudflarestatus.com", "Cloudflare")} reports on
      its own locations. Cloud regions are contacted from your browser, so a failure can also mean a problem between you
      and them. Site checks run on ${ext("https://globalping.io", "Globalping")}.
    </p>
    <h3>Your privacy</h3>
    <p>
      No accounts, cookies or analytics here. Your browser talks to each source directly, so those services see your IP
      address, as with any website you visit. Your settings, watchlist, notes and case file stay on this device.
      ${RELAY ? "A relay on Cloudflare fetches the sources that refuse web pages. It sees your IP address too, and keeps nothing about you." : "Nothing about you is sent to this site, because it has no server to send it to."}
    </p>
    <p>
      “Near you” only asks for your location when you tap the button. Your place stays on this device, never goes into a
      link, and is rounded to about a mile before the weather services and the US Geological Survey are asked about it.
    </p>
    <h3>Map</h3>
    <p>
      ${ext("https://maplibre.org", "MapLibre")}, ${ext("https://openfreemap.org", "OpenFreeMap")},
      ${ext("https://www.openstreetmap.org/copyright", "OpenStreetMap")},
      ${ext("https://www.naturalearthdata.com", "Natural Earth")}, ${ext("https://ourairports.com", "OurAirports")} and
      ${ext("https://www.rainviewer.com", "RainViewer")}. Borders are the map maker's and don't imply a position on any
      dispute.
    </p>
    <h3>Near you</h3>
    <p>
      Forecasts and warnings for places in the US come from the National Weather Service. Elsewhere, forecasts come from
      the ${ext("https://www.met.no", "Norwegian Meteorological Institute")} (CC BY 4.0). Warnings cover the US, Canada
      and the European countries above. A story is listed under “Could reach you” when it’s in the same country,
      involves that country, or is about flights, fuel, trade, outbreaks or online services.
    </p>
    <h3>The digest</h3>
    <p>
      The past 24 hours on one page, put together in your browser whenever you open it. Fixed rules pick and order what
      it shows. Headlines are the newsrooms' own, and no AI writes any of it. The six parts of the world follow the UN's
      list, with the Middle East kept separate.
    </p>
    <h3>The logo</h3>
    <p>
      AIR is static most of the time. It comes in clear, with an orange needle, for an hour after a story of violence,
      disaster or outage reaches four newsrooms. <button class="pin" data-do="intro">Play the opening again</button>
    </p>
    <h3>Keyboard</h3>
    <table class="tbl">
      <tr>
        <td>Search or jump to anything</td>
        <td>/ or Ctrl K</td>
      </tr>
      <tr>
        <td>Switch section</td>
        <td>1 to 7</td>
      </tr>
      <tr>
        <td>Layers and filters</td>
        <td>L</td>
      </tr>
      <tr>
        <td>Map by countries or regions</td>
        <td>R</td>
      </tr>
      <tr>
        <td>Hide or show the left panel</td>
        <td>[</td>
      </tr>
      <tr>
        <td>Close what's open</td>
        <td>Esc</td>
      </tr>
    </table>`;
