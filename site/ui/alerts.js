// Notifications: what's worth interrupting someone for, and how.
import { SEV } from "../config.js";
import { S, D, T } from "../core/state.js";
import { ctry } from "../core/geo.js";
import { html } from "../core/html.js";
import { SIGNS } from "../intel/home.js";
import { breaking } from "../intel/stories.js";
import { warningsFor } from "../intel/travel.js";
import { pulse } from "./map.js";
import { dialog, toast, say } from "./dialogs.js";

const known = new Set();
const was = new Map();
let primed = false;
/** Start telling people about new things. Whatever is already there when the page opens counts as seen. */
export function watch() {
  setInterval(alerts, 5000);
  setTimeout(() => (primed = true), 45000);
}
function alerts() {
  if (T.at) return;
  const news = [];
  const add = (id, t, body, o, color, r) => {
    if (known.has(id)) return;
    known.add(id);
    if (primed) news.push({ id, t, body, o, color, r });
  };
  for (const e of D.events)
    if ((e.sev === 3 || e.mag >= 6.5) && !e.ongoing && !e.dayOnly && Date.now() - e.time < 36e5)
      add(e.id, e.title, e.place, e, SEV[e.sev].color, "event:" + e.id);
    else known.add(e.id);
  for (const q of D.quiet)
    if (!q.known && (q.kinds > 1 || S.watch.includes(q.cc)))
      add(q.id, q.name + " has gone quiet", q.signals.map(s => s.says).join(". "), q, "#b79bff", "quiet:" + q.id);
  for (const s of breaking(D.stories)) {
    const told = s.items.some(i => known.has(i.url));
    s.items.forEach(i => known.add(i.url));
    if (!told)
      add(
        "story:" + s.id,
        "Breaking: " + s.title,
        `${s.outlets.length} newsrooms: ${s.outlets.slice(0, 5).join(", ")}`,
        s.place,
        "#6fb1e4",
        "story:" + s.id,
      );
  }
  for (const cc of S.watch) {
    const r = D.ratings.find(x => x.cc === cc);
    const c = ctry.get(cc);
    const a = D.advice[cc];
    const old = was.get(cc);
    if (!c) continue;
    if (r && (old === undefined || r.score < old)) was.set(cc, r.score);
    else if (r && r.score >= old + 10) {
      was.set(cc, r.score);
      add(
        `rate:${cc}:${r.score}`,
        `${c.name}'s risk rating is up ${r.score - old} points`,
        `Now ${r.score} of 100. ${r.parts[0].why[0]}`,
        c,
        r.level.color,
        "country:" + cc,
      );
    }
    for (const k of D.home.find(x => x.cc === cc)?.kinds || [])
      add(
        `home:${cc}:${k}`,
        `New warning sign in ${c.name}: ${SIGNS[k].name.toLowerCase()}`,
        D.home.find(x => x.cc === cc).signs[k][0].text,
        c,
        "#ff9d3d",
        "country:" + cc,
      );
    for (const w of warningsFor(cc, D))
      if (w.by !== "UK Foreign Office" && w.pts && !w.old && Date.now() - w.changed < 3 * 864e5)
        add(
          `advice:${cc}:${w.by}:${w.changed}`,
          `${w.by} travel warning updated: ${c.name}`,
          w.words,
          c,
          "#ff9d3d",
          "country:" + cc,
        );
    if (a?.changed)
      add(`advice:${cc}:${a.changed}`, `UK travel warning changed: ${c.name}`, a.note, c, "#ff9d3d", "country:" + cc);
  }
  for (const n of news.slice(0, 5)) {
    say(`${n.t}. ${n.body}`);
    if (n.o) pulse(n.o, n.color);
    if (S.alerts && globalThis.Notification?.permission === "granted") notify(n);
  }
}
async function notify(n) {
  const o = {
    body: String(n.body).slice(0, 240),
    tag: n.id,
    icon: "icon-192.png",
    data: { hash: "#" + encodeURIComponent(n.r) },
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return await reg.showNotification(n.t, o);
    const x = new Notification(n.t, o);
    x.onclick = () => {
      focus();
      location.hash = encodeURIComponent(n.r);
      x.close();
    };
  } catch (e) {
    console.debug("notification", e);
  }
}

/** The bell: ask for permission, then switch alerts on or off. */
export async function toggleAlerts() {
  if (!S.alerts) {
    if (!("Notification" in window))
      return dialog(
        "Alerts aren't available here",
        html`<p>
          This browser can't show notifications from web pages. On an iPhone, use Share, then Add to Home Screen, and
          open it from there.
        </p>`,
      );
    if ((await Notification.requestPermission()) !== "granted")
      return dialog(
        "Notifications are blocked",
        html`<p>Allow notifications for this site in your browser settings, then try again.</p>`,
      );
  }
  S.alerts = !S.alerts;
  if (S.alerts)
    dialog(
      "Alerts are on",
      html`<p>
          You'll hear about breaking stories once four newsrooms have them, severe events, earthquakes of magnitude 6.5
          or more, and places where two separate signs of an outage appear together.
        </p>
        <p>
          For countries on your watchlist, you'll also hear when the rating jumps 10 points, its government shows a new
          warning sign at home, an official travel warning changes, or somewhere goes quiet online.
        </p>
        <p>Keep this page open. Alerts stop when it's closed.</p>`,
    );
  else toast("Alerts are off");
}
