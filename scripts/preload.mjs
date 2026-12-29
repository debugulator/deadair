// Lists every script the page needs in site/index.html, so browsers fetch them together instead of discovering them one level at a time.
// Run `npm run preload` after adding, moving or deleting a file in site/. The tests fail if the list is out of date.
import fs from "node:fs";
import path from "node:path";
import { direct } from "./lib.mjs";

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
export const wanted = html =>
  html.replace(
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
