// Opens the site in WebKit, the engine behind Safari and every browser on an iPhone, with the same faked feeds.
// Run: npm run test:webkit. Needs Linux with webkit2gtk-driver and xvfb. Add SHOTS=folder to keep pictures.
import assert from "node:assert";
import fs from "node:fs";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { answer, port, done } from "./fake.mjs";

const has = c => {
  try {
    execFileSync("which", [c], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const [MINI] = fs.globSync("/usr/{lib,libexec}/{*/,}webkit*/MiniBrowser"); // where it lives depends on the Ubuntu version
if (!has("WebKitWebDriver") || !has("Xvfb") || !MINI) {
  console.log("skipped: WebKit isn't installed here");
  process.exit(0);
}
const site = `http://localhost:${port}`;
const nap = ms => new Promise(f => setTimeout(f, ms));
// WebKit's driver can't intercept requests, so a small script on the page sends the outside ones back here.
const SHIM = `(() => {
  const real = window.fetch;
  window.__errs = [];
  addEventListener("error", e => __errs.push("ERROR " + e.message + " " + (e.filename || "") + ":" + e.lineno));
  addEventListener("unhandledrejection", e => __errs.push("PROMISE " + (e.reason && e.reason.message)));
  const log = console.error;
  console.error = (...a) => { __errs.push("console " + a.join(" ").slice(0, 200)); log.apply(console, a); };
  try { sessionStorage.setItem("seen", "1"); } catch {}
  window.WebSocket = class extends EventTarget { close() {} send() {} };
  window.fetch = async (u, o) => {
    const url = new URL(u.url || u, document.baseURI);
    if (url.origin === location.origin) return real(u, o);
    const r = await real("/__answer?u=" + encodeURIComponent(url.href));
    if (r.status === 599) throw new TypeError("Load failed");
    return r;
  };
})();`;
const front = http
  .createServer(async (q, r) => {
    const u = new URL(q.url, site);
    if (u.pathname === "/__shim.js") {
      r.writeHead(200, { "content-type": "text/javascript" });
      return r.end(SHIM);
    }
    if (u.pathname === "/__answer") {
      const a = answer(u.searchParams.get("u"));
      r.writeHead(a ? a.status || 200 : 599, { "content-type": a?.contentType || "text/plain" });
      return r.end(a?.body || "");
    }
    const f = await fetch(site + q.url);
    let body = Buffer.from(await f.arrayBuffer());
    if (u.pathname === "/")
      body = body
        .toString()
        .replace('<script src="boot.js">', '<script src="__shim.js"></script><script src="boot.js">');
    r.writeHead(f.status, { "content-type": f.headers.get("content-type") || "text/plain" });
    r.end(body);
  })
  .listen(0);
await new Promise(f => front.on("listening", f));
const home = `http://localhost:${front.address().port}/`;

const screen = ":" + (90 + Math.floor(Math.random() * 900));
const X = spawn("Xvfb", [screen, "-screen", "0", "1600x1100x24"], { stdio: "ignore" });
const dport = 20000 + Math.floor(Math.random() * 20000);
const driver = spawn("WebKitWebDriver", ["--port=" + dport], {
  stdio: "ignore",
  env: {
    ...process.env,
    DISPLAY: screen,
    GDK_BACKEND: "x11",
    WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: "1",
    LIBGL_ALWAYS_SOFTWARE: "1",
  },
});
await nap(1500);
let session = "";
const call = async (method, path, body) => {
  const r = await fetch(`http://127.0.0.1:${dport}/session${session}${path}`, {
    method,
    body: body && JSON.stringify(body),
  });
  const { value } = await r.json();
  if (value?.error) throw new Error(value.error + ": " + value.message);
  return value;
};
const run = (script, ...args) => call("POST", "/execute/sync", { script, args });
const shot = async name => {
  if (process.env.SHOTS)
    fs.writeFileSync(`${process.env.SHOTS}/${name}.png`, Buffer.from(await call("GET", "/screenshot"), "base64"));
};
const steps = [];
const step = async (name, go) => {
  try {
    await go();
    steps.push("ok   " + name);
  } catch (e) {
    steps.push("FAIL " + name + "\n     " + e.message.split("\n").slice(0, 6).join("\n     "));
    process.exitCode = 1;
  }
};
try {
  const s = await call("POST", "", {
    capabilities: {
      alwaysMatch: { "webkitgtk:browserOptions": { binary: MINI, args: ["--automation", "--features=-Fullscreen"] } },
    },
  });
  session = "/" + s.sessionId;
  for (const [name, width, height] of [
    ["a phone", 440, 752],
    ["a computer", 1440, 900],
  ]) {
    await step(`WebKit draws every section on ${name}`, async () => {
      await call("POST", "/window/rect", { width, height });
      await call("POST", "/url", { url: home });
      await nap(9000);
      const size = await run("return [innerWidth, innerHeight, document.documentElement.scrollWidth]");
      assert.ok(size[2] <= size[0], "nothing sticks out sideways: " + size);
      if (width < 900) {
        const [above, below, logo, title] = await run(`
          const box = s => document.querySelector(s).getBoundingClientRect();
          const nav = box("#nav"), on = box("#nav [aria-current]");
          return [on.top - nav.top, nav.bottom - on.bottom, box(".mini path").left, box("#worktitle").left]`);
        assert.ok(Math.abs(above - below) <= 1.5, `the menu highlight is centred: ${above} above, ${below} below`);
        assert.ok(Math.abs(logo - title) < 3, `the logo lines up with the text: ${logo}, ${title}`);
      }
      const seen = {};
      for (const view of [
        "s:overview",
        "s:countries",
        "s:feed",
        "s:network",
        "s:links",
        "country:CU",
        "digest",
        "digest:places",
        "digest:changes",
      ]) {
        await run("location.hash = arguments[0]", view);
        await nap(900);
        const [text, wide] = await run(
          "const e = document.querySelector(document.body.classList.contains('has-insp') ? '#insp' : '#body'); return [e.innerText, e.scrollWidth - e.clientWidth]",
        );
        seen[view] = text.replace(/\s+/g, " ");
        assert.ok(wide <= 0, view + " fits");
        await shot(`webkit-${width}-${view.replace(/\W/g, "-")}`);
        if (view.startsWith("country")) await run("document.querySelector('#insp [data-do=close]').click()");
      }
      assert.match(seen["s:overview"], /Truck crash kills at least 41 in Nigeria/);
      assert.match(seen["country:CU"], /Why this rating/);
      assert.match(seen.digest, /3 of 34 newsrooms/);
      assert.match(seen["digest:places"], /The internet, worldwide.*Oceania/);
      assert.match(seen["digest:changes"], /Why they moved/);
      assert.deepEqual(await run("return window.__errs"), []);
    });
  }
} finally {
  if (session) await call("DELETE", "").catch(() => {});
  driver.kill();
  X.kill();
  front.close();
  done();
}
console.log(steps.join("\n"));
process.exit();
