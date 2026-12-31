# Dead Air

A live world map of disasters, conflict and internet outages. It shows who is acting against whom, what governments are doing to their own people, and quiet spots where the internet suddenly dropped.

This isn't an official warning service. In an emergency, follow your local authorities.

## How it works

It's a static page with no keys. Each visitor's browser reads the public feeds directly. A small optional relay adds sources that refuse web pages, and the site works without it. Three sources that browsers can't reach are downloaded when the site is deployed.

```
site/app.js            starts everything
site/config.js         the name and the relay
site/config/           sources.js: news accounts and newsrooms   map.js: event types, layers, presets   network.js: services and cloud regions
site/core/             settings and live data, safe page rendering, places, reading sentences, time
site/feeds/            reads the outside world
  schedule.js          which feeds run and how often: start here
  http.js              every request goes through this
  hazards.js  emergencies.js  wikipedia.js  social.js  papers.js  markets.js  advice.js  network.js  context.js  local.js
site/intel/            works out what it means
  pipeline.js          the order everything is worked out in: start here
  rules.js             every scoring number
  digest.js            the daily digest, worked out only while someone is looking at it
site/ui/               draws it
  paint.js             redraws the page     actions.js  what each button does     input.js  clicks and keys
  sections/            the lists on the left, and the digest, which covers the map
  pages/               the details panel, one file per kind of page
  map.js  map-style.js  the map, and how it looks
site/css/              styles, one file per part of the page, loaded in the order listed in index.html
relay/                 the optional relay, a separate program on Cloudflare: see relay/README.md
site/data/             countries, regions and their borders, seas, cities, airports, nuclear plants
scripts/               prepares data before each deploy
tests/                 checks logic, security, accessibility and the whole site in a real browser
```

Data flows one way: feeds, then intel, then ui. The linter refuses code that goes against that.

If one calculation fails, its last good answer stays and the rest carry on. A feed that fails keeps its last good copy and tries again.

Each push to `main` runs the tests, prepares the data and publishes `site/` to GitHub Pages. It also runs every six hours to pick up new data. If a source is down, the last good copy is kept. GitHub pauses the timed run after 60 days without any commits, and any push starts it again.

## Run it locally

```
python3 -m http.server 8000 --directory site
```

Then open http://localhost:8000.

To test it, install Node 22 or later and Google Chrome:

```
npm ci --ignore-scripts
npm run check
```

That runs the linter, the logic tests and the browser tests, the same as every deploy. `npm run format` fixes layout.

On Linux with `webkit2gtk-driver` and `xvfb` installed, it also opens the site in WebKit, the engine every iPhone browser uses. Elsewhere that part skips itself.

`npm run data` downloads the conflict deaths and tracker data, which a local copy otherwise lacks.

## Common changes

- **Rename it:** change `NAME` in `site/config.js`, and the title in `site/index.html`.
- **Add a news account:** add its Bluesky handle to `OUTLETS` in `site/config/sources.js`.
- **Add a local newsroom:** if `https://SITE/wp-json/wp/v2/posts` answers other sites' pages, add it to `PAPERS` in `site/config/sources.js` and run `npm run page`, which also lets the page contact it.
- **Turn the relay on or off:** set `RELAY` in `site/config.js`, or empty it.
- **Change the scoring:** edit `site/intel/rules.js`. The "How ratings work" page reads the same numbers.
- **Add a feed:** write a function in the file in `site/feeds/` that fits, add it to `site/feeds/schedule.js`, and add its host to the policy in `site/index.html`. The feed has to allow requests from browsers (CORS) and need no key. For events, return objects like the others in `hazards.js` and list them in `site/intel/pipeline.js`.
- **Add, move or delete a script, or change the cloud regions:** run `npm run page` afterwards. It updates the lists in `site/index.html`.
- **A town that never shows up:** reports from a war often leave out the country, and a town of under 400,000 people is then ignored. Add it, with each spelling newsrooms use, to `AREAS` in `site/core/gazetteer.js`.
- **Fix a wrong label:** add the headline to `tests/labels.mjs` with what it should become, then change the rule in `site/core/happened.js` or `site/core/text.js` until the tests pass.

## Keeping it quick

Grouping headlines into stories is the slowest step. It only compares posts that share words, waits longer between runs on slower devices, and has a time limit in `tests/news.mjs`. If that test fails, look at `site/intel/stories.js` first.

## Sources

USGS, GDACS, NASA EONET, US National Weather Service, NOAA, WHO, UK Foreign Office (Open Government Licence), Global Affairs Canada (Open Government Licence, Canada), US State Department, OpenFEMA, Environment and Climate Change Canada, Emergency Info BC, International Federation of Red Cross and Red Crescent Societies, INMET (Brazil), Japan Meteorological Agency (website, edited), Hong Kong Observatory, NSW Rural Fire Service, VicEmergency, Emergency WA, GeoNet, MeteoAlarm (CC BY 4.0), US Tsunami Warning Centers, Wikidata, RIPEstat, NASA GIBS, WRI Global Power Plant Database (CC BY 4.0), Uppsala Conflict Data Program (CC BY 4.0), Project 2025 Tracker, Center for Progressive Reform, Wikipedia (CC BY-SA 4.0), Bluesky, Polymarket, IODA (copyright Georgia Tech Research Corporation), Cloudflare, Globalping and RainViewer. The map uses MapLibre, OpenFreeMap, OpenStreetMap, Natural Earth and OurAirports. The typeface is Overpass. Licences for bundled code and fonts are next to the files.
