# The relay

A small program on Cloudflare that reads public sources which refuse web pages, and hands Dead Air short copies of them. Each source is asked once every few minutes, however many people have the site open.

**The site never depends on it.** With the relay down, or with `RELAY` empty in `site/config.js`, everything else carries on.

## Set it up

1. Make a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up). The free plan is enough.
2. In the dashboard, open **Workers & Pages**, choose **Create application**, then connect this repository from GitHub.
3. Set the project name to `deadair-relay`, the root directory to `relay`, and the deploy command to `npx wrangler deploy`. Leave the build command empty.
4. Deploy. The address looks like `https://deadair-relay.NAME.workers.dev`. Opening it shows how each source is doing.
5. Put that address in `RELAY` in `site/config.js`, and in `connect-src` in `site/index.html`.

After that, each push to `main` updates the relay too.

## How it works

```
src/sources.js   everything it may read, in groups: start here
src/read.js      turns each source's reply into a short list of facts
src/desk.js      keeps one copy for everyone, and the last good one when a source is down
src/route.js     decides who gets an answer
src/index.js     joins it to Cloudflare
```

To add a source, add it to a group in `src/sources.js`. A newsroom also needs a line in `WIRES` in `site/config/sources.js`. Check that its terms and `robots.txt` allow this first.

The tests are in `tests/relay.mjs`, and run with everything else.

## Limits on the free plan

100,000 requests a day. A page that's left open uses about 18 an hour, so that's roughly 230 people watching around the clock. Past that, Cloudflare refuses requests until midnight UTC and the site carries on without the relay.
