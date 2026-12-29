// A plain-text situation report from what's on screen, ready to paste anywhere.
import { S, D } from "../core/state.js";
import { stamp, when, ago } from "../core/time.js";
import { ctry } from "../core/geo.js";
import { SIGNS } from "./home.js";
import { actor, LINK_WORDS } from "./relations.js";
import { standing } from "./stories.js";
import { summary } from "./blueprint.js";
import { warningsFor } from "./travel.js";
import { pct, level, end } from "./analysis.js";

const line = s =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .replace(/([\\`*_[\]<>#|])/g, "\\$1")
    .trim();
export function sitrep(at = Date.now()) {
  const r = cc =>
    D.ratings.find(x => x.cc === cc) || { name: ctry.get(cc)?.name, score: 0, change: 0, level: level(0), parts: [] };
  const out = [
    `# Situation report, ${stamp(at)}`,
    "",
    "Built automatically from public feeds. Not checked by a person, and not an official warning.",
    "",
  ];
  const part = (t, l) => {
    if (l.length) out.push("## " + t, "", ...l.map(x => "- " + x), "");
  };
  const rate = x =>
    `**${line(x.name)}**: ${x.score} of 100, ${x.level.name.toLowerCase()}, ${Math.abs(x.change) >= 3 ? (x.change > 0 ? "up " : "down ") + Math.abs(x.change) + " in a day" : "steady"}. ${x.parts
      .flatMap(p => p.why.slice(0, 1))
      .map(w => end(line(w)))
      .join(" ")}`;
  part(
    "Breaking",
    D.stories
      .slice(0, 8)
      .map(
        s =>
          `**${line(s.title)}** (${standing(s).text.replace(/^./, c => c.toLowerCase())}, first seen ${ago(s.first)})`,
      ),
  );
  part(
    "Right now",
    D.brief.map(b => line(b.text)),
  );
  part(
    "Watchlist",
    S.watch.map(
      cc =>
        rate(r(cc)) +
        warningsFor(cc, D)
          .filter(w => w.pts && !w.old)
          .map(w => ` ${w.by}: ${line(w.words.split(". ")[0]).toLowerCase()}.`)
          .join(""),
    ),
  );
  part(
    "Highest risk",
    D.ratings
      .filter(x => !S.watch.includes(x.cc))
      .slice(0, 8)
      .map(rate),
  );
  if (S.split)
    part(
      "Highest risk regions",
      D.regional
        .filter(x => x.level.sev)
        .slice(0, 10)
        .map(x => rate({ ...x, name: `${x.name}, ${ctry.get(x.cc)?.name}` })),
    );
  part(
    "Who is acting against whom, 7 days",
    D.links
      .slice(0, 12)
      .map(
        l =>
          `${line(actor(l.from).name)}: ${LINK_WORDS[l.type]} ${line(actor(l.to).name)}, ${l.n} event${l.n === 1 ? "" : "s"}`,
      ),
  );
  part(
    "Governments and their own people, 14 days",
    D.home
      .slice(0, 10)
      .map(
        h => `**${line(h.name)}**: ${h.kinds.length} of 5 warning signs. ${h.kinds.map(k => SIGNS[k].name).join(", ")}`,
      ),
  );
  const p = summary(D.blueprint);
  if (p)
    part("Project 2025 in the United States", [
      `${p.done} of ${p.all} goals carried out and ${p.going} under way, by the volunteer-run Project 2025 Tracker, last updated ${stamp(p.updated).replace(/,.*$/, "")}.`,
    ]);
  part(
    "Severe events",
    D.events
      .filter(e => e.sev === 3)
      .slice(0, 10)
      .map(e => `${line(e.title)} (${line(e.place)}, ${when(e)})`),
  );
  part(
    "Gone quiet online",
    D.quiet
      .filter(q => !q.known)
      .map(
        q =>
          `${line(q.name)}: ${line(q.signals.map(s => s.says).join("; "))}. ${q.causes[0] ? "Possibly: " + line(q.causes[0].e.title) : "No reported cause"}. Started ${ago(q.since)}`,
      ),
  );
  part(
    "Betting odds",
    D.markets.slice(0, 8).map(m => `${pct(m.p)}: ${line(m.title)}`),
  );
  part(
    "Case file",
    S.cases.map(
      c =>
        `**${line(c.title)}** (${line(c.place)})${c.note ? ": " + line(c.note) : ""}${/^https?:/.test(c.url) ? " " + c.url : ""}`,
    ),
  );
  return out.join("\n");
}
