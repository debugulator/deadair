# Dead Air

A live world map of disasters, conflict and internet outages. It shows who is acting against whom, what governments are doing to their own people, and quiet spots where the internet suddenly dropped.

This isn't an official warning service. In an emergency, follow your local authorities.

## How it works

It's a static page with no server and no keys. Each visitor's browser reads the public feeds directly. Three sources that browsers can't reach are downloaded when the site is deployed.

```
site/app.js        starts everything and turns taps and keys into actions
site/config.js     the name, sources, map layers, sections and presets
site/core/         settings and live data, safe page rendering, places, time
site/feeds/        reads the outside world: events, headlines, warnings, networks
site/intel/        works out what it means: ratings, links, warning signs, reports
site/ui/           draws it: map, lists, details, search, time strip
site/data/         countries, regions and their borders, cities, airports, nuclear plants
scripts/           prepares data: conflict deaths and Project 2025 goals on every deploy, maps rarely
tests/             checks logic, security and the whole site in a real browser
```

Data flows one way: feeds, then intel, then ui. Feeds never touch the page, and ui never fetches events.

Each push to `main` runs the tests, prepares the data and publishes `site/` to GitHub Pages. It also runs every six hours to pick up new data. If a source is down, the last good copy is kept. GitHub pauses the timed run after 60 days without any commits, and any push starts it again.

## Run it locally

```
python3 -m http.server 8000 --directory site
```

Then open http://localhost:8000.

To test it, install Node 22 or later and Google Chrome:

```
npm ci --ignore-scripts
npm run lint
npm test
npm run test:browser
```

`npm run data` downloads the conflict deaths and tracker data, which a local copy otherwise lacks.

## Common changes

- **Rename it:** change `NAME` in `site/config.js`, and the title in `site/index.html`.
- **Add a news account:** add its Bluesky handle to `OUTLETS` in `site/config.js`.
- **Change the scoring:** edit `site/intel/rules.js`. The "How ratings work" page reads the same numbers.
- **Add a feed:** write a function in `site/feeds/sources.js` that returns events, add it to `EVENT_FEEDS`, and add its host to the policy in `site/index.html`. The feed has to allow requests from browsers (CORS) and need no key.

## Sources

USGS, GDACS, NASA EONET, US National Weather Service, NOAA, WHO, UK Foreign Office (Open Government Licence), Global Affairs Canada (Open Government Licence, Canada), US State Department, OpenFEMA, Environment and Climate Change Canada, Emergency Info BC, Wikidata, RIPEstat, NASA GIBS, WRI Global Power Plant Database (CC BY 4.0), Uppsala Conflict Data Program (CC BY 4.0), Project 2025 Tracker, Center for Progressive Reform, Wikipedia (CC BY-SA 4.0), Bluesky, Polymarket, IODA (copyright Georgia Tech Research Corporation), Cloudflare, Globalping and RainViewer. The map uses MapLibre, OpenFreeMap, OpenStreetMap, Natural Earth and OurAirports. The typeface is Overpass. Licences for bundled code and fonts are next to the files.
