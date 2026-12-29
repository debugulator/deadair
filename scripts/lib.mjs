// Shared by the scripts that prepare data before a deploy: careful downloads, CSV reading, and falling back to the last good copy.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const AGENT = "deadair (https://github.com/debugulator/deadair)";
const LIVE = "https://deadair.radiozaza.com/data/";
const DATA = new URL("../site/data/", import.meta.url);
export const readData = name => JSON.parse(fs.readFileSync(new URL(name, DATA)));

/** Download text from one of the allowed hosts, with a time and size limit. A redirect to any other host is refused. */
export async function get(url, { hosts = [new URL(url).hostname], optional = false, max = 150e6 } = {}) {
  const allowed = u =>
    u.protocol === "https:" && hosts.some(h => u.hostname === h || (h.startsWith(".") && u.hostname.endsWith(h)));
  let u = new URL(url);
  let r;
  for (let hops = 0; ; hops++) {
    if (!allowed(u) || hops > 5) throw new Error("unexpected address: " + u.hostname);
    r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(180000), headers: { "user-agent": AGENT } });
    if (r.status < 300 || r.status > 399) break;
    u = new URL(r.headers.get("location"), u);
  }
  if (!r.ok) {
    if (optional) return "";
    throw new Error(`${u.hostname}${u.pathname} answered with error ${r.status}`);
  }
  const parts = [];
  let size = 0;
  for await (const p of r.body) {
    if ((size += p.length) > max) throw new Error(u.pathname + " is far too big");
    parts.push(p);
  }
  return Buffer.concat(parts).toString("utf8");
}

/** Lines of a CSV file as lists of cells. Handles quotes, and commas and line breaks inside them. */
export function* cells(text) {
  let line = [];
  let cell = "";
  let quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += c;
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      line.push(cell);
      cell = "";
    } else if (c === "\n") {
      line.push(cell);
      yield line;
      line = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || line.length) {
    line.push(cell);
    yield line;
  }
}
/** Rows of a CSV file as objects named by its first line. Broken rows are skipped. */
export function* rows(text) {
  let head;
  for (const l of cells(text))
    if (!head) head = l.map(h => h.trim());
    else if (l.length === head.length) yield Object.fromEntries(l.map((v, i) => [head[i], v]));
}

/** The copy of a data file that the live site has now. */
export const live = async name => JSON.parse(await get(LIVE + name));

/** Build a data file. If that fails, reuse the copy the live site has, and if there is none, publish without it. Never stops a deploy. */
export async function publish(name, build, check) {
  let data;
  try {
    data = check(await build());
  } catch (e) {
    console.warn(`::warning::Couldn't refresh ${name} (${e.message}). Keeping what the live site has.`);
    try {
      data = check(JSON.parse(await get(LIVE + name)));
    } catch (x) {
      console.warn(`::warning::No earlier copy of ${name} either (${x.message}). Publishing without it.`);
      return null;
    }
  }
  fs.writeFileSync(new URL(name, DATA), JSON.stringify(data));
  return data;
}
/** True when a script is run directly, not imported by the tests. */
export const direct = url => !!process.argv[1] && url === pathToFileURL(process.argv[1]).href;
