// Decides what a request gets. Kept apart from Cloudflare's own parts so it can be tested anywhere.
export const SITE = "https://deadair.radiozaza.com";
const HEAD = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  vary: "Origin",
};
const reply = (status, body, more) => new Response(JSON.stringify(body), { status, headers: { ...HEAD, ...more } });

/** groups: what may be asked for. shared(): the one place that holds the copies. */
export async function route(request, groups, shared) {
  if (request.method !== "GET") return reply(405, { error: "GET only" }, { allow: "GET" });
  const { pathname } = new URL(request.url);
  // Anyone may look at how the sources are doing. Only the site may read the copies, so nobody else's page can use up the daily allowance by accident.
  const origin = request.headers.get("origin");
  if (pathname === "/" && !origin) return reply(200, await shared().status(), { "cache-control": "no-store" });
  if (origin !== SITE) return reply(403, { error: "This only answers Dead Air" });
  const cors = { "access-control-allow-origin": SITE };
  const name = pathname.match(/^\/v1\/([a-z]+)$/)?.[1];
  if (!name || !Object.hasOwn(groups, name)) return reply(404, { error: "No such group" }, cors);
  try {
    return reply(200, await shared().read(name), { ...cors, "cache-control": "public, max-age=60" });
  } catch (e) {
    console.error(name, e.message);
    return reply(503, { error: "Not available right now" }, { ...cors, "cache-control": "no-store" });
  }
}
