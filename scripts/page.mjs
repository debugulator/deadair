// Keeps two lists in site/index.html up to date, so nobody has to edit them by hand:
// every script the page needs, so browsers fetch them together instead of discovering them one level at a time,
// and every local newsroom the page may contact, taken from PAPERS in site/config.js.
// Run `npm run page` after adding, moving or deleting a script or a newsroom. The tests fail if either list is out of date.
import fs from "node:fs";
import path from "node:path";
import { direct } from "./lib.mjs";
import { PAPERS } from "../site/config.js";

const site = new URL("../site/", import.meta.url).pathname;
const MARK = /( *<!-- scripts -->\n)[\s\S]*?( *<!-- \/scripts -->)/;

/** Every file reached from app.js by ordinary imports, nearest first. */
export function reached() {
  const seen = ["app.js"];
  for (const file of seen)
    for (const [, to] of fs
      .readFileSync(site + file, "utf8")
      .matchAll(/^import [^;]*?from "(\.[^"]+)";|^import "(\.[^"]+)";/gm)) {
      const next = path.join(path.dirname(file), to);
      if (!seen.includes(next)) seen.push(next);
    }
  return seen;
}
const NEWS = /( https:\/\/[^ ;]+\/wp-json\/)+/;
export const wanted = html =>
  html
    .replace(
      NEWS,
      Object.keys(PAPERS)
        .map(at => ` https://${at}/wp-json/`)
        .join(""),
    )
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
