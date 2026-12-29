// Safe page rendering. Everything placed in an html`...` template is escaped unless it is itself an html`...` result,
// so text from feeds can never become markup. render() refuses plain strings.
class Safe {
  constructor(s) {
    this.s = s;
  }
}
const CODES = { "&": "&#38;", "<": "&#60;", ">": "&#62;", '"': "&#34;", "'": "&#39;", "`": "&#96;" };
export const esc = s => String(s ?? "").replace(/[&<>"'`]/g, c => CODES[c]);
const text = v =>
  v == null || v === false || v === true
    ? ""
    : v instanceof Safe
      ? v.s
      : Array.isArray(v)
        ? v.map(text).join("")
        : esc(v);
/** Between tags, true and false draw nothing, so conditions can be written inline. Inside an attribute's quotes they're spelled out, as aria-pressed="true" needs. */
export const html = (parts, ...values) =>
  new Safe(
    parts.reduce(
      (out, p, i) =>
        out +
        p +
        (i < values.length
          ? typeof values[i] === "boolean" && /="$/.test(p)
            ? String(values[i])
            : text(values[i])
          : ""),
      "",
    ),
  );
/** A link target from outside. Anything but http(s) becomes a dead link, which blocks javascript: addresses. */
export const url = u => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : "#";
  } catch {
    return "#";
  }
};

// Trusted Types: browsers that support it will refuse any other code that tries to write markup or load scripts.
const tt = globalThis.trustedTypes;
const policy = tt?.createPolicy("deadair", { createHTML: s => s });
tt?.createPolicy("default", {
  createHTML: s => esc(s),
  createScriptURL: u => {
    const x = new URL(u, location.href);
    if (x.origin === location.origin && /\/(vendor\/maplibre-gl-worker\.mjs|sw\.js)$/.test(x.pathname)) return x.href;
    throw new TypeError("Blocked script address");
  },
});
/** Reads a web page into a separate, script-free document. Only its text and link addresses are ever used. */
export const readPage = s => new DOMParser().parseFromString(policy ? policy.createHTML(s) : s, "text/html");
export function render(el, content) {
  if (!(content instanceof Safe)) throw new TypeError("render() only takes html`...` content");
  if (el._last === content.s) return false;
  el._last = content.s;
  el.innerHTML = policy ? policy.createHTML(content.s) : content.s;
  return true;
}
export const node = content => {
  const d = document.createElement("div");
  render(d, content);
  return d;
};
