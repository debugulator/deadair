// Uses the site the way a person would, in a real browser with fake feeds. Fails on any script error or broken promise.
// Run: npm run test:browser. Add SHOTS=folder to keep pictures.
import assert from "node:assert";
import { open, done } from "./fake.mjs";

const shots = process.env.SHOTS, text = async (p, s) => (await p.innerText(s)).replace(/\s+/g, " "), has = (where, ...words) => words.forEach(w => assert.ok(w instanceof RegExp ? w.test(where) : where.includes(w), `expected ${w} in: ${where.slice(0, 2500)}`));
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };
const steps = []; const step = async (name, run) => { try { await run(); steps.push("ok   " + name); } catch (e) { steps.push("FAIL " + name + "\n     " + e.message.split("\n").slice(0, 4).join("\n     ")); process.exitCode = 1; } };
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

{ // A computer
  const { b, p, errs } = await open({ wait: 9000 });
  await step("feeds, ratings and map load", async () => { has(await text(p, "#body"), "Right now", "Highest risk"); assert.ok(await p.locator(".maplibregl-canvas").count()); await shot(p, "overview"); });
  await step("search opens a country with its details", async () => { await p.fill("#q", "cuba"); await p.waitForTimeout(200); await p.keyboard.press("Enter"); await p.waitForTimeout(800); has(await text(p, "#insp"), "Cuba", "Why this rating", "Avoid all travel"); });
  await step("a saved item keeps its note", async () => { await p.click("#insp [data-do=save]"); await p.click("#nav [data-section=cases]"); await p.fill("[data-note]", "Check port status"); await p.waitForTimeout(400); assert.equal(await p.inputValue("[data-note]"), "Check port status"); });
  await step("links open the reports behind them", async () => { await p.click("#nav [data-section=links]"); await p.locator(".lrow").first().click(); has(await text(p, "#insp"), "Reports behind this"); });
  await step("the time strip looks back", async () => { await p.locator("#scrub").evaluate(e => { e.value = 60; e.dispatchEvent(new Event("input", { bubbles: true })); }); await p.waitForTimeout(300); has(await text(p, "#past"), "Showing"); await p.click("[data-do=live]"); });
  await step("countries break down by region", async () => {
    await p.click("#nav [data-section=countries]"); await p.click("#body [data-val=risk]"); await p.click('#body [data-set="split"]'); await p.waitForTimeout(2500);
    has(await text(p, "#body"), "Sinaloa"); has(await text(p, "#legend"), "Nothing recorded"); await shot(p, "regions");
  });
  await step("a region shows deaths, live internet and its own travel advice", async () => {
    await p.locator(".risk", { hasText: "Sinaloa" }).click(); await p.waitForTimeout(2500); const t = await text(p, "#insp");
    has(t, "Sinaloa", "1,480 deaths", "January to November 2026", "Networks answering", /5\d% of its usual high/, "67% of its internet routes disappeared", "Los Mochis", "Across Mexico"); assert.ok(!t.includes("Tijuana"), "advice for another state isn't shown"); await shot(p, "region");
  });
  await step("too few networks to measure isn't shown as an outage", async () => { await p.evaluate(() => { location.hash = "region:MEX-2706"; }); await p.waitForTimeout(2000); has(await text(p, "#insp"), "Baja California", "Internet routes: too few here to measure", "Tijuana"); await p.evaluate(() => { location.hash = "region:MEX-2711"; }); await p.waitForTimeout(800); });
  await step("shading by internet and by deaths also splits", async () => { await p.click("#layersbtn"); for (const [v, w] of [["net", "Internet drop"], ["wars", "Deaths in a year"]]) { await p.locator("label", { has: p.locator(`input[name=shade][value=${v}]`) }).click(); await p.waitForTimeout(400); has(await text(p, "#legend"), w); } await p.locator("label", { has: p.locator("input[name=shade][value=risk]") }).click(); await p.click("#layers [data-do=layers]"); });
  await step("regions can be found by name and linked to", async () => { await p.fill("#q", "sinal"); await p.waitForTimeout(300); has(await text(p, "#hits"), "Sinaloa, Mexico"); await p.keyboard.press("Escape"); has(decodeURIComponent(p.url()), "region:MEX-2711"); });
  await step("the Project 2025 page adds up", async () => {
    await p.click("#nav [data-section=overview]"); has(await text(p, "#body"), "13 of 40 goals carried out, 13 under way"); await p.locator('[data-open="plan:p2025"]').first().click(); await p.waitForTimeout(400); const t = await text(p, "#insp");
    has(t, "49% by the tracker's own measure", "14 not started", "None of this affects any rating"); await p.locator('[data-part="second"] summary').click(); has(await text(p, "#insp"), "28 of 58 proposals", "comes to 30"); await p.locator('[data-part="goals"] summary').click(); await p.waitForTimeout(300); has(await text(p, "#insp"), "Goal with <img"); await shot(p, "plan");
  });
  await step("hostile text and scripts are stopped", async () => {
    assert.equal(await p.evaluate(() => { try { document.body.insertAdjacentHTML("beforeend", "<img src=x onerror=window.__w=1>"); } catch { /* blocked outright */ } return document.querySelectorAll("img[src=x]").length; }), 0);
    assert.equal(await p.evaluate(() => fetch("https://evil.example/steal").then(() => "sent", () => "blocked")), "blocked"); assert.equal(await p.evaluate(() => window.__w), undefined);
  });
  await step("no script errors", async () => assert.deepEqual(errs.filter(e => !/evil|Content Security|TrustedScript|Trusted/.test(e)), [])); assert.equal(await overflow(p), 0); await b.close();
}
for (const [w, h] of [[390, 844], [320, 640], [844, 390], [768, 1024], [901, 700], [1180, 760]]) { // Phones, tablets and narrow windows
  const { b, p, errs } = await open({ wait: 5000, size: { width: w, height: h }, touch: w < 901, dpr: w < 500 ? 2 : 1 });
  await step(`fits ${w} by ${h}`, async () => { await p.locator(".risk").first().click(); await p.waitForTimeout(700); assert.equal(await overflow(p), 0); assert.deepEqual(errs, []); if (w === 390) { await p.evaluate(() => { location.hash = "region:MEX-2711"; }); await p.waitForTimeout(3000); has(await text(p, "#insp"), "Sinaloa", "1,480 deaths"); assert.equal(await overflow(p), 0); await shot(p, "phone-region"); } });
  await b.close();
}
done(); console.log(steps.join("\n"));
