// The lists on the left (or in the sheet on a phone). Each function draws one section.
import { SECTIONS } from "../config.js";
import { S } from "../core/state.js";
import { overview } from "./sections/overview.js";
import { digest } from "./sections/digest.js";
import { countries } from "./sections/countries.js";
import { feed } from "./sections/news.js";
import { network } from "./sections/network.js";
import { links, cases } from "./sections/more.js";

export const SECTION = { overview, digest, countries, feed, network, links, cases };
export const title = () => SECTIONS[S.section].name;
