# Security

This is a static page with no accounts, cookies or keys. It reads public feeds from each visitor's browser. An optional relay reads a few more.

## How it protects visitors

- Text from feeds can't become markup. Everything is drawn through `site/core/html.js`, which escapes by default and refuses plain strings. Browsers with Trusted Types enforce this too.
- The page can only contact the hosts listed in the Content Security Policy in `site/index.html`.
- Replies are cut off at 20 MB and time out, and carry no cookies.
- The page refuses to run inside another site's frame.
- Links from feeds must be `http` or `https`.
- Settings, watchlist, notes and case file stay on the device, and are checked every time they're read.
- Bundled code is checked against `site/vendor/SHA256SUMS` on every deploy, and deploy steps are pinned to exact commits.

## The relay

- It can only read the addresses written in `relay/src/sources.js`. Visitors pick a group by name, so it can't be used to reach anything else.
- It answers only this site's pages, holds no keys, sets no cookies and keeps nothing about visitors.
- It sends plain facts, never markup. The site checks them again, as it does for every other source.
- If it's down, taken over or removed, the site loses those extra sources and nothing else.

`npm test` and `npm run test:browser` check this before anything is published. The tools they use are pinned in `package-lock.json`, run in a separate job, and never reach the site.

## Reporting a problem

Please use GitHub's private vulnerability reporting: open the repository's Security tab and choose "Report a vulnerability".

## What it can't protect

The page asks about 200 services directly, most of them cloud regions it checks and local newsrooms, so each of them sees the visitor's IP address. People who could be at risk for watching a particular government should use a VPN or Tor.
