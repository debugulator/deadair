// Keeps one copy of every group for everybody. Each source is asked once, however many people are looking, and its last good copy covers for it when it stops answering.
const MOST = 12e6; // characters. In a bad storm, Switzerland alone sends more than four million
const AT_ONCE = 5;
const HOPS = 5; // redirects to follow, all within the source's own site
/** Where a redirect leads, or an error if it leaves the site it came from. Otherwise a source could send the relay anywhere. */
function follow(from, to) {
  const next = new URL(to || "", from);
  const own = new URL(from).hostname.replace(/^www\./, "");
  if (next.protocol !== "https:" || !("." + next.hostname).endsWith("." + own)) throw new Error("sent us elsewhere");
  return next.href;
}
/** Reads a reply while counting it, because a source doesn't have to say how much it's sending. */
async function readCapped(r) {
  if (!r.body) return "";
  const from = r.body.getReader();
  const text = new TextDecoder();
  let out = "";
  for (;;) {
    const { done, value } = await from.read();
    if (done) return out + text.decode();
    out += text.decode(value, { stream: true });
    if (out.length > MOST) {
      await from.cancel();
      throw new Error("too large");
    }
  }
}
const PATIENCE = 25000; // milliseconds. The longest lists take a while to arrive, and nobody waits for them, because the last copy is sent meanwhile

export class Desk {
  /** store has get(key) and put(key, value). get is fetch. */
  constructor(groups, store, get = (...a) => fetch(...a), clock = Date.now) {
    Object.assign(this, { groups, store, get, clock, held: new Map(), jobs: new Map() });
  }
  /** What is held for a group. The promise itself is kept, so two visitors arriving together share one copy. */
  copy(name) {
    if (!this.held.has(name))
      this.held.set(
        name,
        Promise.resolve(this.store.get(name)).then(x => x || { tried: 0, sources: {} }),
      );
    return this.held.get(name);
  }
  /** The newest copy, without waiting when there is one. later(promise) keeps the relay awake until a refresh is done. */
  async read(name, later = () => {}) {
    const c = await this.copy(name);
    if (this.clock() - c.tried > this.groups[name].every || this.jobs.has(name)) {
      const job = this.refresh(name, c);
      if (Object.keys(c.sources).length) later(job);
      else await job;
    }
    return this.shape(name, c);
  }
  /** Ask every source in a group again. Everyone who comes along meanwhile shares the same round. */
  refresh(name, c) {
    if (!this.jobs.has(name)) {
      c.tried = this.clock(); // counted from the attempt, so a source that's down isn't asked by every visitor
      const left = [...this.groups[name].sources];
      const reader = async () => {
        for (let s; (s = left.shift());)
          try {
            c.sources[s.id] = { at: this.clock(), items: s.read(await this.fetch(s.url), this.clock()) };
            if (c.why) delete c.why[s.id];
          } catch (e) {
            console.warn(name, s.id, e.message);
            (c.why ??= {})[s.id] = String(e.message).slice(0, 60);
          }
      };
      const job = Promise.all(Array.from({ length: AT_ONCE }, reader))
        .then(() => this.store.put(name, c))
        .catch(e => console.error(name, e.message))
        .finally(() => this.jobs.delete(name));
      this.jobs.set(name, job);
    }
    return this.jobs.get(name);
  }
  async fetch(url) {
    const signal = AbortSignal.timeout(PATIENCE); // for the whole journey, not each step
    for (let hops = 0; hops <= HOPS; hops++) {
      const r = await this.get(url, {
        headers: {
          "user-agent": "DeadAir/1.0 (+https://deadair.radiozaza.com)",
          accept: "application/json, application/xml, text/xml, */*;q=0.5",
        },
        redirect: "manual",
        signal,
      });
      if (r.status > 299 && r.status < 400) {
        url = follow(url, r.headers.get("location"));
        continue;
      }
      if (!r.ok) throw new Error("answered " + r.status);
      return await readCapped(r);
    }
    throw new Error("too many redirects");
  }
  shape(name, c) {
    const now = this.clock();
    const { keep, sources } = this.groups[name];
    const good = sources.filter(s => now - c.sources[s.id]?.at < keep);
    return {
      at: now,
      of: sources.length,
      sources: Object.fromEntries(good.map(s => [s.id, c.sources[s.id]])),
    };
  }
  /** How each source is doing, for whoever looks after the relay. */
  async status() {
    const out = {};
    for (const [name, g] of Object.entries(this.groups)) {
      const c = await this.copy(name);
      out[name] = Object.fromEntries(
        g.sources.map(s => {
          const x = c.sources[s.id];
          const last = x
            ? `${x.items.length} items, ${Math.round((this.clock() - x.at) / 6e4)} min ago`
            : "no answer yet";
          return [s.id, c.why?.[s.id] ? `${last} (${c.why[s.id]})` : last];
        }),
      );
    }
    return out;
  }
}
