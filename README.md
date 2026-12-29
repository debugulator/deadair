# Dead Air

A live world map of disasters, conflict and internet outages. It also looks for quiet spots: places where the internet suddenly dropped, matched against whatever is happening nearby.

This isn't an official warning service. In an emergency, follow your local authorities.

## How it works

It's a static page with no server, no build step and no keys. Each visitor's browser reads the public feeds directly.

```
site/config.js     the name, news accounts, cloud regions, status pages, map symbols
site/sources.js    disaster, conflict, headline and post feeds
site/network.js    outage detection, cloud checks, quiet spots, site checks
site/geo.js        finds places inside headlines
site/analysis.js   risk ratings, the briefing and daily counts
site/app.js        the map, filters, lists and alerts
site/data/         countries, cities, regions and airports
scripts/test.mjs   checks for headline reading and quiet spots
scripts/make_data.py   rebuilds site/data/ from open data
```

Each push to `main` runs the tests and publishes `site/` to GitHub Pages.

## Run it locally

```
python3 -m http.server 8000 --directory site
```

Then open http://localhost:8000.

## Common changes

- **Rename it:** change `NAME` in `site/config.js`, and the title in `site/index.html`.
- **Add a news account:** add its Bluesky handle to `OUTLETS` in `site/config.js`.
- **Add a feed:** write a function in `site/sources.js` that returns events, then add it to `EVENT_FEEDS`. The feed has to allow requests from browsers (CORS) and need no key.

## Sources

USGS, GDACS, NASA EONET, US National Weather Service, NOAA, WHO, Wikipedia (CC BY-SA 4.0), Bluesky, Polymarket, IODA (copyright Georgia Tech Research Corporation), Cloudflare, Globalping and RainViewer. The map uses MapLibre, OpenFreeMap, OpenStreetMap, Natural Earth and OurAirports. The typeface is Overpass. Licences for bundled code and fonts are next to the files.
