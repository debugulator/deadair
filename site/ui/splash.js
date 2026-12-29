// The opening screen. Every feed is a station on the dial: the needle finds each one as it answers, and DEAD sharpens as they come in.
// AIR stays broken up unless a story is breaking, which is also how the logo in the header behaves.
import { HEALTH } from "../core/state.js";

const MIN = 1700;
const ENOUGH = 5200;
const PACE = 110; // milliseconds: shortest showing, when to stop waiting for slow feeds, time between stations
const REST = { dead: [9, -14, 18, -11, 7], air: [2, 12, -4, 15, 4] }; // how far each slice of a word slides when the signal is bad
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
let stop = null;

/** Show it, unless boot.js decided this visit doesn't need it. live() says whether a story is breaking. again replays it. */
export function splash(live, again = false) {
  const root = document.documentElement;
  const box = document.querySelector("#splash");
  const $ = s => box.querySelector(s);
  if (stop || (!again && root.classList.contains("no-splash"))) return;
  root.classList.remove("no-splash");
  box.hidden = false;
  box.className = "on";
  $(".dial").replaceChildren();
  for (const e of box.querySelectorAll("[style]")) e.removeAttribute("style");
  const still = calm();
  const born = performance.now();
  const rest = [...document.body.children].filter(e => e !== box && !e.matches("script,noscript,.sprite"));
  const found = new Set();
  const marks = new Map();
  const slices = { dead: box.querySelectorAll(".dead .band"), air: box.querySelectorAll(".air .band") };
  let last = null;
  let settled = false;
  let timer = 0;
  for (const e of rest) e.inert = true;
  root.classList.add("splashing");

  const slide = (word, much, noise) =>
    slices[word].forEach((s, i) => {
      s.style.transform = `translateX(${(REST[word][i] * much + (still ? 0 : (Math.random() - 0.5) * 26 * noise)).toFixed(1)}px)`;
    });
  const point = x => {
    const t = $(".tuned");
    const half = t.offsetWidth / 2;
    $(".pin").style.transform = `translateX(${x.toFixed(1)}px)`;
    t.style.transform = `translateX(${(Math.min(innerWidth - half - 16, Math.max(half + 16, x)) - half).toFixed(1)}px)`;
  };
  const home = () => {
    const d = $(".dead").getBoundingClientRect();
    const a = $(".air").getBoundingClientRect();
    return a.top > d.top + 4 ? innerWidth / 2 : (d.right + a.left) / 2;
  };

  function step() {
    const all = Object.entries(HEALTH);
    const age = performance.now() - born;
    const back = all.filter(([id, h]) => h.state !== "wait" && !found.has(id));
    if (all.length && !marks.size)
      all.forEach(([id], i) => {
        const m = document.createElement("i");
        m.style.left = ((i + 0.5) / all.length) * 100 + "%";
        marks.set(id, m);
        $(".dial").append(m);
      });
    for (const [id, h] of back.slice(0, Math.ceil(back.length / 7))) {
      found.add(id);
      marks.get(id)?.classList.add(h.state);
      last = [id, h];
    }
    if (last) {
      $(".tuned b").textContent = (last[1].state === "bad" ? "No answer: " : "") + last[1].name;
      $(".tuned span").textContent =
        `${all.filter(([id, h]) => found.has(id) && h.state === "good").length} of ${all.length} feeds`;
    }
    point(last && !still ? ((parseFloat(marks.get(last[0])?.style.left) || 50) / 100) * innerWidth : home());
    const share = all.length ? found.size / all.length : 0;
    const blur = Math.max(0, 1 - share / 0.6);
    box.classList.toggle("sharp", blur < 0.12);
    slide("dead", blur, blur);
    slide("air", 1, 0.5 + blur * 0.5);
    if ((all.length && back.length < 2 && (age > ENOUGH || (age > MIN && share > 0.85))) || age > ENOUGH + 1800) {
      settle();
      timer = setTimeout(leave, still ? 0 : 650);
    }
  }
  /** Come to rest looking like the logo in the header. */
  function settle() {
    if (settled) return;
    settled = true;
    clearInterval(timer);
    box.classList.add("sharp", "rest");
    box.classList.toggle("live", live());
    slide("air", 1, 0);
    point(home());
  }
  /** Shrink into the header, or into the small icon on a phone. */
  function leave() {
    if (!stop) return;
    settle();
    clearTimeout(timer);
    stop = null;
    removeEventListener("keydown", key);
    box.onclick = null;
    const word = document.querySelector(".wordmark");
    const big = word.getBoundingClientRect();
    const mini = document.querySelector(".mini").getBoundingClientRect();
    const wide = big.width > 0;
    const k = big.width / word.viewBox.baseVal.width;
    const w = q => $(q).viewBox.baseVal.width * k;
    // Measure everything first. Moving one piece before measuring the next would make it jump instead of glide.
    const pin = $(".pin");
    const at = { x: pin.offsetLeft, y: pin.offsetTop, width: pin.offsetWidth, height: pin.offsetHeight };
    const box1 = $(".dead").getBoundingClientRect();
    const box2 = $(".air").getBoundingClientRect();
    const moves = still
      ? []
      : wide
        ? [
            [$(".dead"), box1, big.left, big.top, w(".dead")],
            [$(".air"), box2, big.left + word.querySelector(".clear use").x.baseVal.value * k, big.top, w(".air")],
            [pin, at, big.left + (word.querySelector(".needle").getBBox().x - 4.25) * k, big.top, 8.5 * k, big.height],
          ]
        : [
            [$(".dead"), box1, mini.left, mini.top + mini.height / 3, mini.width / 2],
            [$(".air"), box2, mini.left + mini.width / 2, mini.top + mini.height / 3, mini.width / 2],
            [pin, at, mini.left + mini.width / 2 - 2, mini.top + mini.height * 0.1, 4.4, mini.height * 0.8],
          ];
    for (const [e, r, x, y, width, height] of moves)
      e.style.transform = `translate(${(x - r.x).toFixed(1)}px,${(y - r.y).toFixed(1)}px) scale(${(width / r.width).toFixed(4)},${((height || (r.height * width) / r.width) / r.height).toFixed(4)})`;
    box.classList.add("gone");
    for (const e of rest) e.inert = false;
    setTimeout(
      () => {
        box.hidden = true;
        root.classList.remove("splashing");
      },
      still ? 0 : 540,
    );
  }
  const key = e => {
    if (!["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) {
      e.preventDefault();
      leave();
    }
  };
  stop = leave;
  addEventListener("keydown", key);
  box.onclick = leave;
  timer = setInterval(step, PACE);
  step();
}
/** Clear it straight away, such as when the page couldn't start. */
export const clear = () => stop?.();
