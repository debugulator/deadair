// The name and the relay are set here. Everything else you're likely to want to change is in config/, and can be imported from this file.
import { OUTLETS, PAPERS, WIRES } from "./config/sources.js";

export const NAME = "Dead Air";

// The address of the relay in relay/, such as "https://deadair-relay.NAME.workers.dev", or "" to do without one. Also goes in connect-src in index.html.
export const RELAY = "https://deadair-relay.radiozaza.workers.dev";

export * from "./config/sources.js";
export * from "./config/map.js";
export * from "./config/network.js";

export const NEWSROOMS =
  Object.keys(OUTLETS).length + Object.keys(PAPERS).length + (RELAY ? Object.keys(WIRES).length : 0);
