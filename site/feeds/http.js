// Every request to an outside service goes through here: timeouts, a size limit, no cookies, and errors in plain words.

/** Reads a reply while counting it, because a feed doesn't have to say how much it's sending. */
async function readCapped(r, c, max = 20e6) {
  const from = r.body.getReader();
  const text = new TextDecoder();
  let size = 0;
  let out = "";
  for (;;) {
    const { done, value } = await from.read();
    if (done) return out + text.decode();
    if ((size += value.length) > max) {
      c.abort();
      throw new Error("sent far too much data");
    }
    out += text.decode(value, { stream: true });
  }
}
export const getJSON = async (url, ms) => JSON.parse(await getText(url, ms));
export async function getText(url, ms = 25000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("answered with error " + r.status);
    return await readCapped(r, c);
  } catch (e) {
    throw new Error(
      e.name === "AbortError" ? "took too long to answer" : e.name === "TypeError" ? "couldn't be reached" : e.message,
      { cause: e },
    );
  } finally {
    clearTimeout(t);
  }
}
export const utc = s => {
  const v = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + "Z");
  return Number.isFinite(v) ? v : Date.now();
};
export const pause = ms => new Promise(f => setTimeout(f, ms));
