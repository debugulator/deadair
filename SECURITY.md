# Security

This is a static page with no server, accounts, cookies or keys. It reads public feeds from each visitor's browser.

## How it protects visitors

- Text from feeds can't become markup. Everything is drawn through `site/core/html.js`, which escapes by default and refuses plain strings. Browsers with Trusted Types enforce this too.
- The page can only contact the hosts listed in the Content Security Policy in `site/index.html`.
- Replies are cut off at 20 MB and time out, and carry no cookies.
- The page refuses to run inside another site's frame.
- Links from feeds must be `http` or `https`.
- Settings, watchlist, notes and case file stay on the device, and are checked every time they're read.
- Bundled code is checked against `site/vendor/SHA256SUMS` on every deploy, and deploy steps are pinned to exact commits.

`npm test` and `npm run test:browser` check this before anything is published. The tools they use are pinned in `package-lock.json`, run in a separate job, and never reach the site.

## Reporting a problem

Please use GitHub's private vulnerability reporting: open the repository's Security tab and choose "Report a vulnerability".

## What it can't protect

The page asks about 130 services directly, most of them cloud regions it checks, so each of them sees the visitor's IP address. People who could be at risk for watching a particular government should use a VPN or Tor.
