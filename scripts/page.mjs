// Keeps two lists in site/index.html up to date, so nobody has to edit them by hand:
// every script the page needs, so browsers fetch them together instead of discovering them one level at a time,
// and every local newsroom and cloud region the page may contact, taken from PAPERS and CLOUDS in the site's config.
// Run `npm run page` after adding, moving or deleting a script or a newsroom. The tests fail if either list is out of date.
import fs from "node:fs";
import path from "node:path";
import { direct } from "./lib.mjs";
import { PAPERS, CLOUDS } from "../site/config.js";

const site = new URL("../site/", import.meta.url).pathname;
const MARK = /( *<!-- scripts -->\n)[\s\S]*?( *<!-- \/scripts -->)/;

/** Every file reached from app.js by ordinary imports, nearest first. */
export function reached() {
  const seen = ["app.js"];
  for (const file of seen)
    for (const [, to] of fs
      .readFileSync(site + file, "utf8")
      .matchAll(/^(?:import|export) [^;]*?from "(\.[^"]+)";|^import "(\.[^"]+)";/gm)) {
      const next = path.join(path.dirname(file), to);
      if (!seen.includes(next)) seen.push(next);
    }
  return seen;
}
// Cloud regions, each by its full name. A wildcard would also let the page talk to anything that anyone rents there.
const REGIONS =
  /(?: https:\/\/(?:dynamodb\.[\w-]+\.amazonaws|[\w-]+\.api\.cognitive\.microsoft|objectstorage\.[\w-]+\.oraclecloud|oss-[\w-]+\.aliyuncs)\.com)+/;
const regions = () => CLOUDS.flatMap(c => c.regions.map(r => " " + new URL(c.url(r.id)).origin)).join("");
const NEWS = /( https:\/\/[^ ;]+\/wp-json\/)+/;
export const wanted = html =>
  html
    .replace(
      NEWS,
      Object.keys(PAPERS)
        .map(at => ` https://${at}/wp-json/`)
        .join(""),
    )
    .replace(REGIONS, regions)
    .replace(
      MARK,
      (_, a, b) =>
        a +
        reached()
          .map(f => `    <link rel="modulepreload" href="${f}" />\n`)
          .join("") +
        b,
    );

if (direct(import.meta.url))
  fs.writeFileSync(site + "index.html", wanted(fs.readFileSync(site + "index.html", "utf8")));
