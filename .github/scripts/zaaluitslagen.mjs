// Haalt officiële uitslagen van poule B op hockey.nl en vult ze in de zaal-apps in
// (alle wedstrijden van de poule, ook die van Rosmalen).
// Coachcodes komen uit GitHub-secrets. Zonder code: alleen lezen en tonen (droogtest).
import { chromium } from "playwright";

const TEAMS = [
  { naam: "MO12-1", team: "https://www.hockey.nl/match-center#/team/17863|185904/overview", app: "https://eikenlaan-webapps.nl/zaal-mo12-1/", code: process.env.ZAAL_MO12_CODE },
  { naam: "JO14-2", team: "https://www.hockey.nl/match-center#/team/18995|186008/overview", app: "https://eikenlaan-webapps.nl/zaal-jo14-2/", code: process.env.ZAAL_JO14_CODE },
];
const POULE = "B";
let logs = [];
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

async function leesUitslagen(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  // cookiebanner: niet-noodzakelijke cookies weigeren
  for (let i = 0; i < 10; i++) {
    const knop = page.getByRole("button", { name: /alles weigeren|weigeren|deny/i }).first();
    if (await knop.isVisible().catch(() => false)) { await knop.click().catch(() => {}); break; }
    await wacht(1000);
  }
  try {
    await page.waitForFunction(() => document.querySelector("match-center")?.shadowRoot?.querySelector("a[href*=competitions]"), null, { timeout: 45000 });
  } catch (e) {
    const diag = await page.evaluate(() => ({ titel: document.title, url: location.href, mc: !!document.querySelector("match-center"), shadow: !!document.querySelector("match-center")?.shadowRoot,
      shadowTekst: (document.querySelector("match-center")?.shadowRoot?.textContent || "").slice(0, 300), body: document.body.innerText.slice(0, 400) }));
    console.log("DIAG", JSON.stringify(diag));
    console.log("CONSOLE", logs.slice(-15).join(" | "));
    throw e;
  }
  return await page.evaluate(async (POULE) => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    const sr = document.querySelector("match-center").shadowRoot;
    const re = new RegExp("Poule " + POULE + "$");
    const a = [...sr.querySelectorAll("a[href*=competitions]")].find((x) => re.test(x.textContent.trim()));
    if (!a) throw new Error("geen poule-link");
    a.click();
    let b; for (let i = 0; i < 30 && !b; i++) { await w(500); b = [...sr.querySelectorAll("button")].find((x) => x.textContent.trim().toLowerCase() === "uitslagen"); }
    if (!b) throw new Error("geen uitslagen-knop");
    b.click();
    let t = ""; for (let i = 0; i < 30; i++) { await w(500); t = [...sr.children].map((c) => c.innerText || "").join("\n").replace(/\n{2,}/g, "\n"); if (/\nUitslagen\n[\s\S]*\d+-\d+/.test(t)) break; }
    window.__ruw = t;
    const L = t.split(/\nUitslagen\n/).pop().split("\n"), out = [];
    for (let i = 0; i < L.length; i++) if (re.test(L[i].trim())) out.push(L[i], L[i + 1], L[i + 2], L[i + 3]);
    return out.join("\n");
  }, POULE);
}

async function invullen(page, t, tekst) {
  await page.goto(t.app + "?c=" + encodeURIComponent(t.code) + "&r=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => typeof window.importPlak === "function" && typeof EDIT !== "undefined" && EDIT === true, null, { timeout: 30000 });
  return await page.evaluate((x) => window.importPlak(x), tekst);
}

const browser = await chromium.launch();
let fout = false;
for (const t of TEAMS) {
  const page = await browser.newPage({ locale: "nl-NL", timezoneId: "Europe/Amsterdam", viewport: { width: 1280, height: 900 },
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" });
  logs = []; page.on("console", (m) => logs.push(m.type() + ":" + m.text().slice(0, 150))); page.on("requestfailed", (r) => logs.push("FAILED " + r.url().slice(0, 100) + " " + (r.failure()?.errorText || "")));
  try {
    let tekst = "";
    for (let poging = 1; poging <= 2 && !tekst; poging++) {
      try { tekst = await leesUitslagen(page, t.team); } catch (e) { if (poging === 2) throw e; await wacht(3000); }
    }
    const n = tekst.split("\n").filter((r) => /^\s*\d{1,2}\s*-\s*\d{1,2}\s*$/.test(r)).length;
    console.log(`${t.naam}: ${n} uitslagen gelezen in poule ${POULE}`);
    if (process.env.ZAAL_DEBUG) { console.log("GELEZEN:\n" + tekst); console.log("RUW:\n" + (await page.evaluate(() => window.__ruw || "")).slice(0, 6000)); }
    if (!tekst) continue;
    if (!t.code) { console.log(`${t.naam}: geen coachcode ingesteld, droogtest:\n${tekst}`); continue; }
    const r = await invullen(page, t, tekst);
    if (r.fout) throw new Error(r.fout);
    console.log(`${t.naam}: ${r.opgeslagen.length ? r.opgeslagen.length + " opgeslagen: " + r.opgeslagen.join("; ") : "niets nieuw"}`);
  } catch (e) { fout = true; console.error(`${t.naam}: FOUT ${e.message}`); }
  finally { await page.close(); }
}
await browser.close();
process.exit(fout ? 1 : 0);
