// Dead Air's relay. It reads a fixed list of public sources that refuse web pages, and hands the site short, plain copies.
// It holds no keys, sets no cookies and keeps nothing about visitors. The site works without it.
import { DurableObject } from "cloudflare:workers";
import { GROUPS } from "./sources.js";
import { Desk } from "./desk.js";
import { route } from "./route.js";

/** One of these exists, so that everybody shares the same copies. */
export class Shared extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.state = state;
    this.desk = new Desk(GROUPS, state.storage);
  }
  read(name) {
    return this.desk.read(name, job => this.state.waitUntil(job));
  }
  status() {
    return this.desk.status();
  }
}
export default {
  fetch: (request, env) => route(request, GROUPS, () => env.SHARED.get(env.SHARED.idFromName("one"))),
};
